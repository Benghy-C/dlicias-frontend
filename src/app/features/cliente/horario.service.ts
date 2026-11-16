import { HttpClient } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { environment } from 'src/environments/environment';

export interface EstadoHorario {
  abierto: boolean;
  /** La web deja pedir ahora (en pruebas puede ser true aunque el local esté cerrado). */
  aceptaPedidos: boolean;
  validado: boolean;
  apertura: string;
  cierre: string;
  mensaje: string;
}

/** Horario de atención del local (lo calcula el backend en hora de Lima). */
@Injectable({ providedIn: 'root' })
export class HorarioService {
  private readonly http = inject(HttpClient);
  readonly estado = signal<EstadoHorario | null>(null);
  private ultimaConsulta = 0;

  /** Consulta el horario; reutiliza la respuesta durante un minuto. */
  actualizar(forzar = false) {
    if (!forzar && Date.now() - this.ultimaConsulta < 60_000 && this.estado()) return;
    this.ultimaConsulta = Date.now();
    this.http.get<EstadoHorario>(`${environment.apiUrl}/horario`).subscribe({
      next: estado => this.estado.set(estado),
      // Si no se puede consultar, no se bloquea nada en la web: el backend igual valida al crear el pedido.
      error: () => this.ultimaConsulta = 0,
    });
  }
}
