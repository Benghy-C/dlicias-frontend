import { Injectable } from '@angular/core';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Observable, catchError, throwError } from 'rxjs';
import { environment } from 'src/environments/environment';

export interface DatosRuc {
  ruc: string;
  razonSocial?: string;
  direccion?: string;
  /** false cuando el servidor no puede consultar SUNAT: la razón social se escribe a mano. */
  consultaDisponible: boolean;
}

const PESOS = [5, 4, 3, 2, 7, 6, 5, 4, 3, 2];

/** Formato SUNAT: 11 dígitos, prefijo 10/15/16/17/20 y dígito verificador (módulo 11). */
export function rucValido(ruc: string): boolean {
  if (!/^(10|15|16|17|20)\d{9}$/.test(ruc)) return false;
  const suma = PESOS.reduce((acc, peso, i) => acc + Number(ruc[i]) * peso, 0);
  const resto = 11 - (suma % 11);
  const esperado = resto === 10 ? 0 : resto === 11 ? 1 : resto;
  return esperado === Number(ruc[10]);
}

@Injectable({ providedIn: 'root' })
export class FacturaRucService {
  private readonly baseUrl = environment.apiUrl;

  constructor(private readonly http: HttpClient) {}

  consultar(ruc: string): Observable<DatosRuc> {
    return this.http.get<DatosRuc>(`${this.baseUrl}/comprobantes/ruc/${ruc}`).pipe(
      catchError((err: HttpErrorResponse) =>
        throwError(() => new Error(err.error?.mensaje || 'No se pudo validar el RUC. Intenta de nuevo.')))
    );
  }
}
