import { DecimalPipe } from '@angular/common';
import { Component, OnInit, OnDestroy, ChangeDetectorRef, HostListener } from '@angular/core';
import { Router } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { Subscription } from 'rxjs';
import { EmpleadoService } from '../empleado.service';
import { RepartoService } from './reparto.service';
import { PedidoRealtimeService } from '../../../core/realtime/pedido-realtime.service';
import { PersonalSidebarComponent } from '../components/personal-sidebar/personal-sidebar.component';
import { mostrarAvisoCliente } from '../../cliente/cliente-aviso';

type FiltroReparto = 'por-recoger' | 'en-camino';

@Component({
  selector: 'app-delivery',
  standalone: true,
  imports: [DecimalPipe, FormsModule, PersonalSidebarComponent],
  templateUrl: './reparto.component.html',
  styleUrls: ['../styles/personal-base.css', './reparto.component.css'],
})
export class RepartoComponent implements OnInit, OnDestroy {
  pedidos: any[] = [];
  cargando = true;
  errorCarga = false;
  filtro: FiltroReparto = 'por-recoger';
  procesandoId: number | null = null;

  // Validación del documento al entregar
  pedidoSeleccionado: any = null;
  documentoIngresado = '';
  errorDocumento = '';
  validando = false;

  mostrarModalCerrar = false;

  private updateSubscription: Subscription | undefined;

  constructor(
    private readonly router: Router,
    private readonly empleadoService: EmpleadoService,
    private readonly deliveryService: RepartoService,
    private readonly pedidoRealtime: PedidoRealtimeService,
    private readonly cd: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    this.cargarPedidos();
    this.updateSubscription = this.pedidoRealtime.escuchar('delivery').subscribe(() => this.cargarPedidos(false));
  }

  ngOnDestroy(): void {
    this.updateSubscription?.unsubscribe();
  }

  // ===== Vista =====
  contar(filtro: FiltroReparto): number {
    return this.pedidos.filter(p => p.estado?.id === (filtro === 'por-recoger' ? 3 : 6)).length;
  }

  get pedidosFiltrados(): any[] {
    const estado = this.filtro === 'por-recoger' ? 3 : 6;
    return this.pedidos.filter(p => p.estado?.id === estado).sort((a, b) => a.id - b.id);
  }

  esContraentrega(p: any): boolean {
    return p.pagos?.length > 0 && p.pagos[0].tipoPago?.id === 1;
  }

  tienePago(p: any): boolean {
    return p.pagos?.length > 0;
  }

  enlaceGoogleMaps(pedido: { latitudEntrega?: number; longitudEntrega?: number; direccionEntrega?: string }): string | null {
    const { latitudEntrega, longitudEntrega, direccionEntrega } = pedido;
    const destino = typeof latitudEntrega === 'number' && typeof longitudEntrega === 'number'
      ? `${latitudEntrega},${longitudEntrega}`
      : direccionEntrega?.trim();
    return destino ? `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(destino)}` : null;
  }

  // ===== Datos =====
  cargarPedidos(mostrarCarga = true) {
    if (mostrarCarga) this.cargando = true;
    this.deliveryService.getPedidosDelivery().subscribe({
      next: (data) => {
        this.pedidos = (data || []).filter(p => p.cliente?.id !== 1);
        this.cargando = false;
        this.errorCarga = false;
        this.cd.detectChanges();
      },
      error: () => {
        this.cargando = false;
        this.errorCarga = true;
        this.cd.detectChanges();
      }
    });
  }

  enCamino(pedido: any) {
    if (this.procesandoId) return;
    this.procesandoId = pedido.id;
    this.deliveryService.marcarEnCamino(pedido.id).subscribe({
      next: (actualizado) => {
        this.pedidos = this.pedidos.map(p => (p.id === actualizado.id ? actualizado : p));
        this.procesandoId = null;
        mostrarAvisoCliente(`Pedido #${pedido.numeroPedidoCliente ?? pedido.id} en camino`, 'Lo verás en la pestaña "En camino".', 'success', 2600);
        this.cd.detectChanges();
      },
      error: () => {
        this.procesandoId = null;
        mostrarAvisoCliente('No se pudo actualizar', 'Intenta de nuevo.', 'error', 3000);
        this.cd.detectChanges();
      }
    });
  }

  abrirModalDocumento(pedido: any) {
    this.pedidoSeleccionado = pedido;
    this.documentoIngresado = '';
    this.errorDocumento = '';
    setTimeout(() => document.getElementById('reparto-documento')?.focus());
  }

  cerrarModal() {
    if (this.validando) return;
    this.pedidoSeleccionado = null;
  }

  confirmarDocumento() {
    if (this.validando) return;
    const documento = this.documentoIngresado.trim();
    if (!this.esDocumentoValido(documento)) {
      this.errorDocumento = 'Ingresa un DNI de 8 dígitos o un CE de 9 a 12 caracteres.';
      return;
    }

    this.validando = true;
    this.errorDocumento = '';
    this.deliveryService.validarDNIEntrega(this.pedidoSeleccionado.id, documento).subscribe({
      next: (actualizado) => {
        this.validando = false;
        this.pedidos = this.pedidos.filter(p => p.id !== actualizado.id);
        this.pedidoSeleccionado = null;
        mostrarAvisoCliente('Pedido entregado', 'El documento coincide. ¡Buen trabajo!', 'success', 2800);
        this.cd.detectChanges();
      },
      error: (err) => {
        this.validando = false;
        this.errorDocumento = typeof err.error === 'string' && err.error ? err.error : 'El documento no coincide con el del cliente.';
        this.cd.detectChanges();
      }
    });
  }

  esDocumentoValido(doc: string): boolean {
    return /^[0-9]{8}$/.test(doc) || /^[A-Za-z0-9]{9,12}$/.test(doc);
  }

  // ===== Sesión =====
  CerrarSesion(event?: Event) {
    event?.preventDefault();
    this.mostrarModalCerrar = true;
  }

  confirmarCerrarSesion() {
    this.empleadoService.logout();
    this.mostrarModalCerrar = false;
    void this.router.navigate(['/personal/iniciar-sesion']);
  }

  @HostListener('document:keydown.escape')
  alPresionarEscape() {
    this.mostrarModalCerrar = false;
    this.cerrarModal();
  }
}
