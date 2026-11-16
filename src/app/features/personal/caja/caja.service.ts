import { environment } from 'src/environments/environment';
import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';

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
  imprimirComprobante(idPedido: number, idTipoComprobante: number, metodoPago: number,
    factura?: { ruc: string; razonSocial: string; direccion: string }) {
    let params = new HttpParams().set('metodoPago', metodoPago);
    if (factura) {
      params = params.set('ruc', factura.ruc).set('razonSocial', factura.razonSocial).set('direccion', factura.direccion);
    }
    return this.http.get(`${this.baseUrl}/pagos/imprimir/${idPedido}/${idTipoComprobante}`, { params, responseType: 'text' });
  }
}
