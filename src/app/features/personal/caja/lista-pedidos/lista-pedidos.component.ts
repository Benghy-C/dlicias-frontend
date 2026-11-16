import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { CajaService } from '../caja.service';
import { Router } from '@angular/router';
import { Subscription } from 'rxjs';
import { EmpleadoService } from '../../empleado.service';
import { PedidoRealtimeService } from '../../../../core/realtime/pedido-realtime.service';
import { PersonalSidebarComponent } from '../../components/personal-sidebar/personal-sidebar.component';

type FiltroCaja = 'por-cobrar' | 'en-cocina' | 'todos';

@Component({
  selector: 'app-lista-pedidos',
  standalone: true,
  imports: [DatePipe, DecimalPipe, FormsModule, PersonalSidebarComponent],
  templateUrl: './lista-pedidos.component.html',
  styleUrls: ['../../styles/personal-base.css', './lista-pedidos.component.css']
})
export class ListaPedidosComponent implements OnInit, OnDestroy {
  
  pedidos: any[] = [];
  isLoading = true;
  errorCarga = false;
  filtro: FiltroCaja = 'por-cobrar';
  busqueda = '';
  private updateSubscription: Subscription | undefined;

  
  //modales 
  mostrarModal = false;
  modalTitulo = '';
  modalMensaje = '';
  modalTipo: 'success' | 'error' | 'confirm' = 'success';
  

  modalAccion: 'cerrarSesion' | 'confirmarPago' | 'entregarPedido' | null = null;
  pedidoSeleccionado: any = null;

  constructor(
    private readonly cajeroService: CajaService, 
    private readonly router: Router,
    private readonly cd: ChangeDetectorRef,
    private readonly empleadoService: EmpleadoService,
    private readonly pedidoRealtime: PedidoRealtimeService
    
  ) {}

  ngOnInit() {
    this.cargarPedidos(true);
    this.updateSubscription = this.pedidoRealtime.escuchar('cajero').subscribe(() => {
      this.cargarPedidos(false);
    });
  }

  ngOnDestroy() {
    if (this.updateSubscription) {
      this.updateSubscription.unsubscribe();
    }
  }

  cargarPedidos(mostrarSpinner: boolean = true) {
    if (mostrarSpinner) this.isLoading = true;
    
    this.cajeroService.listarPedidos().subscribe({
      next: (data) => {
        this.pedidos = data || [];
        this.pedidos.sort((a: any, b: any) => {
            if (a.estado?.id === 3 && b.estado?.id !== 3) return -1;
            if (a.estado?.id !== 3 && b.estado?.id === 3) return 1;
            return b.id - a.id;
        });
        this.isLoading = false;
        this.errorCarga = false;
        this.cd.detectChanges(); 
      },
      error: (err) => {
        console.error("Error cargando pedidos:", err);
        this.isLoading = false;
        this.errorCarga = true;
        this.cd.detectChanges(); 
      }
    });
  }

  irACobrar(idPedido: number) {
    sessionStorage.setItem('idPedidoACobrar', idPedido.toString());
    void this.router.navigate(['/personal/caja']);
  }

  confirmarPagoEfectivo(p: any) {
    this.pedidoSeleccionado = p;
    this.modalAccion = 'confirmarPago';
    this.modalTitulo = 'Confirmar Pago';
    this.modalMensaje = `¿Confirmas que el cliente pagó S/ ${p.totalPedido} en efectivo?`;
    this.modalTipo = 'confirm';
    this.mostrarModal = true;
  }
  
  entregarPedidoWeb(p: any) {
    this.pedidoSeleccionado = p;
    this.modalAccion = 'entregarPedido';
    this.modalTitulo = 'Confirmar Entrega';
    this.modalMensaje = 'Pedido ya pagado. ¿Marcar como entregado?';
    this.modalTipo = 'confirm';
    this.mostrarModal = true;
  }

  esPorCobrar(p: any): boolean {
    return p.estado?.id === 3 && this.esLocal(p);
  }

  contar(filtro: FiltroCaja): number {
    return this.pedidos.filter(p => this.coincideFiltro(p, filtro)).length;
  }

  private coincideFiltro(p: any, filtro: FiltroCaja): boolean {
    if (filtro === 'por-cobrar') return this.esPorCobrar(p);
    if (filtro === 'en-cocina') return p.estado?.id === 1 || p.estado?.id === 2;
    return true;
  }

  get pedidosFiltrados(): any[] {
    const texto = this.busqueda.trim().toLowerCase().replace('#', '');
    return this.pedidos.filter(p => {
      if (!this.coincideFiltro(p, this.filtro)) return false;
      if (!texto) return true;
      return String(p.id).includes(texto) || this.nombreCliente(p).toLowerCase().includes(texto);
    });
  }

  nombreCliente(p: any): string {
    if (this.esLocal(p)) return 'Salón';
    return `${p.cliente?.nombre ?? 'Cliente'} ${p.cliente?.apellido ?? ''}`.trim();
  }

  esLocal(p: any): boolean {
    return p.cliente?.id === 1;
  }

  esWebEfectivo(p: any): boolean {
    if (this.esLocal(p)) return false;
    if (p.pagos && p.pagos.length > 0) {
        const ultimoPago = p.pagos[p.pagos.length - 1];
        const metodo = ultimoPago.tipoPago?.nombreTipoPago?.toLowerCase() || '';
        return metodo === 'efectivo';
    }
    return false;
  }

  esWebPagadoOnline(p: any): boolean {
    if (this.esLocal(p)) return false;

    if (p.pagos && p.pagos.length > 0) {
        const ultimoPago = p.pagos[p.pagos.length - 1];
        const metodo = ultimoPago.tipoPago?.nombreTipoPago?.toLowerCase() || '';
        return metodo !== 'efectivo';
    }
    return false;
  }


  //FUNCIONES DE MODAL

  mostrarAlertaCerrarSesion() {
    this.modalTipo = 'confirm';
    this.modalTitulo = 'Confirmar Cierre';
    this.modalMensaje = '¿Estás seguro de que deseas cerrar sesión?';
    this.modalAccion = 'cerrarSesion';
    this.mostrarModal = true;
  }

  cerrarModal() {
    this.mostrarModal = false;
    this.modalAccion = null;
  }

  ejecutarAccion() {
    if (this.modalAccion === 'cerrarSesion') {
      this.finalizarLogout();
    } 
    else if (this.modalAccion === 'confirmarPago' && this.pedidoSeleccionado) {
       this.cajeroService.cambiarEstadoPedido(this.pedidoSeleccionado.id, 5).subscribe({
        next: () => {
          this.cargarPedidos(false);
          this.cerrarModal();
        },
        error: () => this.cerrarModal()
      });
    } 
    else if (this.modalAccion === 'entregarPedido' && this.pedidoSeleccionado) {
       this.cajeroService.cambiarEstadoPedido(this.pedidoSeleccionado.id, 5).subscribe({
        next: () => {
          this.cargarPedidos(false);
          this.cerrarModal();
        },
        error: () => this.cerrarModal()
      });
    }
  }

  finalizarLogout() {
    this.empleadoService.logout();
    this.cerrarModal();
    void this.router.navigate(['/personal/iniciar-sesion']);
  }

  CerrarSesion(event: Event) {
    event.preventDefault();
    this.mostrarAlertaCerrarSesion();
  }

  

  // --- Menu ---
  ListaPedidos(e:Event){ e.preventDefault(); this.cargarPedidos(false); }
  Facturar(e:Event){ e.preventDefault(); this.router.navigate(['/personal/caja']); }
}
