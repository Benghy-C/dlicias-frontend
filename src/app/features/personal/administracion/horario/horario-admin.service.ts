import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from 'src/environments/environment';
import { EstadoHorario } from '../../../cliente/horario.service';

export interface DiaSemana {
  /** 1 = lunes … 7 = domingo */
  dia: number;
  nombre: string;
  abierto: boolean;
  /** "HH:mm" */
  apertura: string;
  cierre: string;
}

export interface DiaEspecial {
  /** "AAAA-MM-DD" */
  fecha: string;
  cerrado: boolean;
  apertura: string | null;
  cierre: string | null;
  motivo: string | null;
}

export interface PausaPedidos {
  activa: boolean;
  indefinida: boolean;
  /** Fecha ISO o null */
  hasta: string | null;
  motivo: string | null;
  usuario: string | null;
}

export interface ConfiguracionHorario {
  dias: DiaSemana[];
  especiales: DiaEspecial[];
  pausa: PausaPedidos;
  estado: EstadoHorario;
}

/** Configuración del horario de atención (solo administrador). */
@Injectable({ providedIn: 'root' })
export class HorarioAdminService {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/horario`;

  obtener(): Observable<ConfiguracionHorario> {
    return this.http.get<ConfiguracionHorario>(`${this.url}/config`);
  }

  guardarSemana(dias: DiaSemana[]): Observable<ConfiguracionHorario> {
    return this.http.put<ConfiguracionHorario>(`${this.url}/semana`, dias);
  }

  guardarEspecial(especial: DiaEspecial): Observable<ConfiguracionHorario> {
    return this.http.put<ConfiguracionHorario>(`${this.url}/especiales`, especial);
  }

  eliminarEspecial(fecha: string): Observable<ConfiguracionHorario> {
    return this.http.delete<ConfiguracionHorario>(`${this.url}/especiales/${fecha}`);
  }

  /** minutos = null: hasta reanudar a mano. */
  pausar(minutos: number | null, motivo: string): Observable<ConfiguracionHorario> {
    return this.http.post<ConfiguracionHorario>(`${this.url}/pausa`, { minutos, motivo });
  }

  reanudar(): Observable<ConfiguracionHorario> {
    return this.http.delete<ConfiguracionHorario>(`${this.url}/pausa`);
  }
}
