import { ModalDirective } from '../../../shared/directives/modal.directive';
import { mostrarAvisoCliente } from '../cliente-aviso';
import { ClienteNavComponent } from '../components/cliente-nav/cliente-nav.component';
import { CarritoStorage } from '../carrito/carrito.storage';
import { Component, OnInit, OnDestroy, ChangeDetectorRef, inject } from '@angular/core';
import { Router, ActivatedRoute } from '@angular/router';
import { HttpClient } from '@angular/common/http';
import { CommonModule } from '@angular/common';
import { ClienteService } from '../cliente.service';
import { Subscription } from 'rxjs';
import { environment } from 'src/environments/environment';
import { PedidoRealtimeService } from '../../../core/realtime/pedido-realtime.service';

@Component({
  selector: 'app-historial',
  standalone: true,
  imports: [ClienteNavComponent, ModalDirective, CommonModule],
  templateUrl: './mis-pedidos.component.html',
  styleUrls: ['../styles/cliente-portal.css', './mis-pedidos.component.css'],
})
export class MisPedidosComponent implements OnInit, OnDestroy {
  
  //Variables
  mostrarModalCancelar = false;
  pedidoACancelar: number | null = null; 
  idPedidoReal: number | null = null; 
  pedidos: any[] = []; 
  errorHistorial = false;
  cargando: boolean = true; 

  private updateSubscription: Subscription | undefined;

  private readonly carritoStorage = inject(CarritoStorage);

  constructor(
    private readonly router: Router,
    private readonly route: ActivatedRoute,
    private readonly http: HttpClient,
    private readonly clienteService: ClienteService,
    private readonly pedidoRealtime: PedidoRealtimeService,
    private readonly cdr: ChangeDetectorRef
  ) {}

  ngOnInit() {
 
    // DETECTAR SI VENIMOS DE UN PAGO EXITOSO NIUBIZ

    const limpiar = this.route.snapshot.queryParamMap.get('limpiar');

    if (limpiar === 'true') {
        console.log('Retorno de Niubiz detectado. Limpiando...');
        
        // Borrar el carrito visualmente
        this.carritoStorage.vaciar();
        
        // Notificar éxito
        this.notify('¡Pago Procesado!', 'Tu pedido ha sido enviado a cocina correctamente.', 'success', 5000);

        // LIMPIEZA SILENCIOSA
        window.history.replaceState({}, document.title, '/mis-pedidos');
    }

    // CARGAR LA LISTA DE PEDIDOS 
    this.cargarHistorial(true);

    const clienteStr = localStorage.getItem('cliente');
    const cliente = clienteStr ? JSON.parse(clienteStr) : null;

    if (cliente?.id) {
      this.updateSubscription = this.pedidoRealtime.escuchar('cliente', cliente.id).subscribe(() => {
        this.cargarHistorial(false);
      });
    }
  }

  ngOnDestroy() {
    if (this.updateSubscription) {
      this.updateSubscription.unsubscribe();
    }
  }

  cargarHistorial(mostrarLoading: boolean = false) {
    const clienteStr = localStorage.getItem('cliente'); 

    if (!clienteStr) {
      if (this.updateSubscription) this.updateSubscription.unsubscribe();
      void this.router.navigate(['/iniciar-sesion']);
      return;
    }

    const cliente = JSON.parse(clienteStr);
    
    if (mostrarLoading) {
      this.cargando = true;
      this.errorHistorial = false;
    }

    this.http.get<any[]>(`${environment.apiUrl}/pedidos/historial/${cliente.id}`).subscribe({
      next: (data) => {
        // Ordenar por fecha (más reciente primero)
        data.sort((a, b) => new Date(b.fechaPedido).getTime() - new Date(a.fechaPedido).getTime());
        this.pedidos = data;
        this.cargando = false;
        this.errorHistorial = false;
        this.cdr.detectChanges(); 
      },
      error: (err) => {
        console.error('Error al cargar historial:', err);
        this.cargando = false;
        
        // Solo redirigir si es error de autenticación real
        if(err.status === 403 || err.status === 401) {
             console.warn('Sesión expirada o inválida. Redirigiendo...');
             this.clienteService.logout();
             void this.router.navigate(['/iniciar-sesion']);
        } else {
          this.errorHistorial = true;
          this.cdr.detectChanges();
        }
      },
    });
  }

  // Helpers para Estilos
  getClassEstado(nombre: string): string {
    switch (nombre) {
      case 'Pendiente': return 'status-pendiente';
      case 'Preparando': return 'status-preparando';
      case 'Listo': return 'status-listo';
      case 'Completado': return 'status-completado';
      case 'Cancelado': return 'status-cancelado';
      case 'En camino': return 'status-encamino';
      default: return 'status-pendiente';
    }
  }

  getIconEstado(nombre: string): string {
    switch (nombre) {
      case 'Pendiente': return 'bi-hourglass-split';
      case 'Preparando': return 'bi-fire';
      case 'Listo': return 'bi-check-circle-fill';
      case 'Completado': return 'bi-bag-check-fill';
      case 'Cancelado': return 'bi-x-octagon-fill';
      case 'En camino': return 'bi-geo-alt-fill';
      default: return 'bi-circle';
    }
  }

  confirmarCancelacion(idPedido: number) {
    const pedido = this.pedidos.find((p) => p.id === idPedido);
    this.pedidoACancelar = pedido ? pedido.numeroPedidoCliente : idPedido; 
    this.idPedidoReal = idPedido; 
    this.mostrarModalCancelar = true;
  }

  cerrarModalCancelacion() {
    this.mostrarModalCancelar = false;
    this.pedidoACancelar = null;
    this.idPedidoReal = null;
  }

  ejecutarCancelacionPedido() {
    if (this.idPedidoReal === null) return;

    const idPedido = this.idPedidoReal;
    const pedido = this.pedidos.find((p) => p.id === idPedido);
    const numeroCliente = pedido ? pedido.numeroPedidoCliente : idPedido;

    this.cerrarModalCancelacion();

    this.http.put(`${environment.apiUrl}/pedidos/cancelar/${idPedido}`, {}).subscribe({
      next: () => {
        this.notify('Pedido Cancelado', `El pedido #${numeroCliente} ha sido cancelado.`, 'success', 2500);
        this.pedidos = this.pedidos.map((pedido) =>
          pedido.id === idPedido
            ? { ...pedido, estado: { ...pedido.estado, id: 4, nombre: 'Cancelado' } }
            : pedido
        );
        this.cdr.detectChanges();
      },
      error: (err) => {
        console.error('Error al cancelar:', err);
        this.notify('Error', 'No se pudo cancelar el pedido.', 'error', 3000);
      },
    });
  }

  // --- Navegación ---
  inicio(event: Event) { event.preventDefault(); void this.router.navigate(['/']); }

  // --- Notificaciones ---
  private notify(title: string, message = '', type: 'success' | 'error' | 'warn' = 'success', timeout = 1800) {
    mostrarAvisoCliente(title, message, type, timeout);
  }
}
