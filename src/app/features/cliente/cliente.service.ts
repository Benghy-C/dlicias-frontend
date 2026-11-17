import { CarritoStorage } from './carrito/carrito.storage';
import { environment } from 'src/environments/environment';
import { Injectable, inject } from '@angular/core';
import { AnaliticaService } from '../../core/analitica/analitica.service';
import { HttpClient } from '@angular/common/http';
import { BehaviorSubject, Observable, tap } from 'rxjs';

export interface TipoDocumento {
  id: number;
  nombreDocumento?: string;
}

export interface Cliente {
  id?: number;
  nombre: string;
  apellido: string;
  direccion: string;
  telefono: number;
  numeroDocumento: number;
  correo: string;
  contrasena: string;
  tipoDocumento: TipoDocumento;
}

@Injectable({
  providedIn: 'root'
})
export class ClienteService {

  private readonly baseUrl = environment.apiUrl + '/clientes';
  private readonly apiUrlPagos = environment.apiUrl + '/pagos';

  // Inicializa basado en si existe el token
  private readonly isLoggedInSubject = new BehaviorSubject<boolean>(this.hasToken());
  public isLoggedIn$ = this.isLoggedInSubject.asObservable();

  private readonly analitica = inject(AnaliticaService);

  constructor(private readonly http: HttpClient, private readonly carritoStorage: CarritoStorage) {}
  
  private hasToken(): boolean {
    return !!localStorage.getItem('token'); 
  }

  estaLogueado(): boolean {
    return this.hasToken();
  }

  logout() {
    this.carritoStorage.migrarCarritoAnterior();
    localStorage.removeItem('token');   
    localStorage.removeItem('cliente'); 
    localStorage.removeItem('usuario'); 
    this.carritoStorage.sincronizar();
    this.isLoggedInSubject.next(false); 
  }

  getClientes(): Observable<Cliente[]> {
    return this.http.get<Cliente[]>(this.baseUrl);
  }

  crearCliente(cliente: Cliente): Observable<Cliente> {
    return this.http.post<Cliente>(`${this.baseUrl}/crear`, cliente);
  }

  obtenerClientePorId(id: number): Observable<Cliente> {
    return this.http.get<Cliente>(`${this.baseUrl}/${id}`);
  }

  actualizarCliente(id: number, cliente: Cliente): Observable<Cliente> {
    return this.http.put<Cliente>(`${this.baseUrl}/${id}`, cliente);
  }

  eliminarCliente(id: number): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/${id}`);
  }

  login(datosLogin: any): Observable<any> {
    return this.http.post<any>(`${this.baseUrl}/login`, datosLogin).pipe(
      tap((response: any) => {
        if (response.token) {
          this.carritoStorage.migrarCarritoAnterior();
          localStorage.setItem('token', response.token);
          localStorage.setItem('cliente', JSON.stringify(response.cliente)); 
          this.carritoStorage.incorporarInvitado();
          this.isLoggedInSubject.next(true);
          this.analitica.inicioDeSesion();
        }
      })
    );
  }

  // METODOS PARA PEDIDOS
  obtenerHistorial(idCliente: number): Observable<any[]> {
     return this.http.get<any[]>(`${environment.apiUrl}/pedidos/historial/${idCliente}`);
  }

  cancelarPedido(idPedido: number): Observable<void> {
    return this.http.put<void>(`${environment.apiUrl}/pedidos/cancelar/${idPedido}`, {});
  }

  // METODOS NIUBIZ
  disponibilidadNiubiz(): Observable<{ disponible: boolean }> {
    return this.http.get<{ disponible: boolean }>(`${this.apiUrlPagos}/niubiz/disponibilidad`);
  }

  iniciarPagoNiubiz(idPedido: number): Observable<{
    sessionKey: string; merchantId: string; purchaseNumber: string; amount: number;
  }> {
    return this.http.post<{ sessionKey: string; merchantId: string; purchaseNumber: string; amount: number }>(
      `${this.apiUrlPagos}/niubiz/iniciar/${idPedido}`, null);
  }

  confirmarPagoNiubiz(payload: { idPedido: number; transactionToken: string }): Observable<unknown> {
    return this.http.post(`${this.apiUrlPagos}/niubiz/confirmar`, payload);
  }

  // Para cambiar contraseña
  cambiarContrasenaPerfil(datos: any): Observable<any> {
    return this.http.put(`${this.baseUrl}/cambiar-contrasena-perfil`, datos, { responseType: 'text' });
  }

  // --- NUEVO MÉTODO PARA VALIDAR SESIÓN ---
  validarSesion(): Observable<any> {
    return this.http.get(`${this.baseUrl}/perfil`); 
  }
}
