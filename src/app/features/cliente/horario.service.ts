import { HttpClient } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { environment } from 'src/environments/environment';

export interface EstadoHorario {
  abierto: boolean;
  /** La web deja pedir ahora (en pruebas puede ser true aunque el local esté cerrado). */
  aceptaPedidos: boolean;
  validado: boolean;
  /** Horario del tramo actual o del próximo, para mostrar ("6:00 p. m."). */
  apertura: string;
  cierre: string;
  /** Texto corto: "Abierto ahora · hasta las 12:00 a. m.", "Cerrado · abrimos hoy a las 6:00 p. m." */
  mensaje: string;
  /** El local está en horario, pero el administrador pausó los pedidos web. */
  pausado: boolean;
  motivoPausa: string | null;
  pausaHasta: string | null;
  /** "hoy a las 6:00 p. m.", "mañana a las …", "el lunes a las …" o null si no hay apertura programada. */
  proximaApertura: string | null;
  /** Frase para el aviso del cliente cuando no se puede pedir. */
  detalle: string;
}

/** Horario de atención del local (lo calcula el backend en hora de Lima). */
@Injectable({ providedIn: 'root' })
export class HorarioService {
  private readonly http = inject(HttpClient);
  readonly estado = signal<EstadoHorario | null>(null);
  private ultimaConsulta = 0;

  private vigilando = false;

  /**
   * Mantiene el estado al día mientras la página está abierta: lo vuelve a consultar cada minuto
   * y al regresar a la pestaña, así un cambio del administrador (pausa, cierre) llega sin recargar.
   */
  vigilar() {
    if (this.vigilando || typeof window === 'undefined') return;
    this.vigilando = true;
    window.setInterval(() => { if (document.visibilityState === 'visible') this.actualizar(true); }, 60_000);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') this.actualizar();
    });
  }

  /** Consulta el horario; reutiliza la respuesta durante un minuto. */
  actualizar(forzar = false) {
    if (!forzar && Date.now() - this.ultimaConsulta < 30_000 && this.estado()) return;
    this.ultimaConsulta = Date.now();
    this.http.get<EstadoHorario>(`${environment.apiUrl}/horario`).subscribe({
      next: estado => this.estado.set(estado),
      // Si no se puede consultar, no se bloquea nada en la web: el backend igual valida al crear el pedido.
      error: () => this.ultimaConsulta = 0,
    });
  }
}
