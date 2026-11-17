import { environment } from 'src/environments/environment';
import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';

export type MetodoCobro = 'EFECTIVO' | 'TARJETA' | 'YAPE' | 'PLIN';

export interface CobroCaja {
  id: number;
  idPedido: number;
  codigo: string;
  cliente: string;
  metodo: MetodoCobro;
  monto: number;
  comprobante: string | null;
  comprobanteUrl: string | null;
  usuario: string | null;
  fecha: string;
  /** true si ya pertenece a un cierre de caja anterior. */
  cerrado: boolean;
}

export interface ResumenTurno {
  cantidad: number;
  total: number;
  porMetodo: Record<MetodoCobro, number>;
  desde: string | null;
}

export interface JornadaCaja {
  fecha: string;
  cobros: CobroCaja[];
  turno: ResumenTurno;
}

export interface CierreCaja {
  id: number;
  usuario: string;
  desde: string | null;
  hasta: string;
  cantidad: number;
  total: number;
  porMetodo: Record<MetodoCobro, number>;
  fondoInicial: number;
  efectivoEsperado: number;
  efectivoContado: number;
  diferencia: number;
  nota: string | null;
}

@Injectable({ providedIn: 'root' })
export class CajaService {
  private readonly baseUrl = environment.apiUrl;

  constructor(private readonly http: HttpClient) {}

  // Pedidos activos del salón (los que cobra caja). GET /pedidos es solo para el administrador.
  listarPedidos() {
    return this.http.get<any[]>(`${this.baseUrl}/pedidos/ListPedidos`);
  }

  // Cambiar estado de pedido
  cambiarEstadoPedido(idPedido: number, idEstado: number): Observable<any> {
    return this.http.put(`${this.baseUrl}/pedidos/cambiarEstado/${idPedido}/${idEstado}`, {});
  }

  // Buscar pedido por numero
  buscarPedido(idPedido: number): Observable<any> {
    return this.http.get(`${this.baseUrl}/pedidos/buscar/${idPedido}`);
  }

  // Número del día que dice el cliente (#057), en la jornada actual.
  buscarPorNumeroDelDia(numero: number): Observable<any> {
    return this.http.get(`${this.baseUrl}/pedidos/del-dia/${numero}`);
  }

  // Generar boleta o factura
  generarPago(pago: any): Observable<any> {
    return this.http.post(`${this.baseUrl}/pagos/crear`, pago);
  }

  finalizarPedido(idPedido: number): Observable<any> {
    return this.http.put(`${this.baseUrl}/pedidos/finalizar/${idPedido}`, {});
  }

  // Imprimir comprobante (abrir PDF)
  // En factura se envían los datos del adquirente; el backend vuelve a validar el RUC.
  /** Emite la boleta o factura en Nubefact. Devuelve el número del comprobante y el enlace a su PDF. */
  imprimirComprobante(idPedido: number, idTipoComprobante: number, metodoPago: number,
    factura?: { ruc: string; razonSocial: string; direccion: string },
    boleta?: { tipoDocumento: string; documento: string; nombre: string }) {
    let params = new HttpParams().set('metodoPago', metodoPago);
    if (factura) {
      params = params.set('ruc', factura.ruc).set('razonSocial', factura.razonSocial).set('direccion', factura.direccion);
    }
    if (boleta) {
      params = params.set('tipoDocumento', boleta.tipoDocumento).set('documento', boleta.documento).set('nombre', boleta.nombre);
    }
    return this.http.get<{ comprobante: string; pdf: string; yaExistia?: string }>(
      `${this.baseUrl}/pagos/imprimir/${idPedido}/${idTipoComprobante}`, { params });
  }

  // ===== Cobros del turno y cierre de caja =====
  jornada() {
    return this.http.get<JornadaCaja>(`${this.baseUrl}/caja/jornada`);
  }

  cerrarCaja(datos: { fondoInicial: number; efectivoContado: number; nota: string }) {
    return this.http.post<CierreCaja>(`${this.baseUrl}/caja/cierre`, datos);
  }

  cierres(limite = 10) {
    return this.http.get<CierreCaja[]>(`${this.baseUrl}/caja/cierres`, { params: { limite } });
  }

  /** Consulta el DNI en RENIEC (Decolecta). consultaDisponible = false: el nombre se escribe a mano. */
  consultarDni(dni: string) {
    return this.http.get<{ dni: string; nombre?: string; consultaDisponible: boolean }>(`${this.baseUrl}/comprobantes/dni/${dni}`);
  }
}
