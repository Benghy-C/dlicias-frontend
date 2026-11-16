import { Component, OnInit, OnDestroy, ChangeDetectorRef, HostListener } from '@angular/core';
import { Router } from '@angular/router';
import { DatePipe } from '@angular/common';
import { Subscription } from 'rxjs';
import { EmpleadoService } from '../empleado.service';
import { CocinaService } from './cocina.service';
import { PedidoRealtimeService } from '../../../core/realtime/pedido-realtime.service';
import { PersonalSidebarComponent } from '../components/personal-sidebar/personal-sidebar.component';
import { mostrarAvisoCliente } from '../../cliente/cliente-aviso';

const MINUTOS_DEMORA = 20;

@Component({
  selector: 'app-chef',
  standalone: true,
  imports: [DatePipe, PersonalSidebarComponent],
  templateUrl: './cocina.component.html',
  styleUrls: ['../styles/personal-base.css', './cocina.component.css'],
})
export class CocinaComponent implements OnInit, OnDestroy {
  pedidos: any[] = [];
  isLoading = true;
  procesandoId: number | null = null;
  ahora = Date.now();

  pedidoSeleccionado: any = null;
  mostrarModalCerrar = false;

  private readonly subs = new Subscription();
  private reloj?: ReturnType<typeof setInterval>;

  constructor(
    private readonly router: Router,
    private readonly chefService: CocinaService,
    private readonly empleadoService: EmpleadoService,
    private readonly pedidoRealtime: PedidoRealtimeService,
    private readonly cdr: ChangeDetectorRef
  ) {}

  ngOnInit() {
    this.cargarPedidos();
    this.subs.add(this.pedidoRealtime.escuchar('chef').subscribe(() => this.cargarPedidos(false)));
    // Actualiza los minutos de espera cada 30 segundos.
    this.reloj = setInterval(() => {
      this.ahora = Date.now();
      this.cdr.detectChanges();
    }, 30_000);
  }

  ngOnDestroy() {
    this.subs.unsubscribe();
    clearInterval(this.reloj);
  }

  get porPreparar(): any[] {
    return this.pedidos.filter(p => p.estado?.id === 1).sort((a, b) => a.id - b.id);
  }

  get enPreparacion(): any[] {
    return this.pedidos.filter(p => p.estado?.id === 2).sort((a, b) => a.id - b.id);
  }

  minutosEspera(pedido: any): number {
    const inicio = new Date(pedido.fechaPedido).getTime();
    return Number.isFinite(inicio) ? Math.max(0, Math.floor((this.ahora - inicio) / 60_000)) : 0;
  }

  esDemorado(pedido: any): boolean {
    return this.minutosEspera(pedido) >= MINUTOS_DEMORA;
  }

  textoEspera(pedido: any): string {
    const min = this.minutosEspera(pedido);
    if (min < 1) return 'Recién llegado';
    if (min < 60) return `Hace ${min} min`;
    return `Hace ${Math.floor(min / 60)} h ${min % 60} min`;
  }

  nombreCliente(pedido: any): string {
    if (pedido.cliente?.id === 1) return 'Salón';
    return `${pedido.cliente?.nombre ?? 'Cliente'} ${pedido.cliente?.apellido ?? ''}`.trim();
  }

  cargarPedidos(mostrarCarga = true) {
    if (mostrarCarga) this.isLoading = true;
    this.chefService.listarPedidosGlobales().subscribe({
      next: (data) => {
        this.pedidos = (data ?? []).filter(p => p.estado?.id === 1 || p.estado?.id === 2);
        this.isLoading = false;
        this.ahora = Date.now();
        this.cdr.detectChanges();
      },
      error: (err) => {
        console.error('Error cargando pedidos', err);
        this.isLoading = false;
        this.cdr.detectChanges();
      }
    });
  }

  empezarCoccion(pedido: any) {
    if (this.procesandoId) return;
    this.procesandoId = pedido.id;
    this.chefService.cambiarEstadoPedido(pedido.id, 2).subscribe({
      next: (actualizado) => {
        this.pedidos = this.pedidos.map(item => item.id === actualizado.id ? actualizado : item);
        this.procesandoId = null;
        this.cdr.detectChanges();
      },
      error: () => {
        this.procesandoId = null;
        mostrarAvisoCliente('No se pudo empezar', 'Intenta de nuevo.', 'error', 3000);
        this.cdr.detectChanges();
      }
    });
  }

  confirmarTerminar(pedido: any) {
    this.pedidoSeleccionado = pedido;
  }

  cerrarModalCompletar() {
    if (this.procesandoId) return;
    this.pedidoSeleccionado = null;
  }

  ejecutarTerminarPedido() {
    if (!this.pedidoSeleccionado || this.procesandoId) return;
    const id = this.pedidoSeleccionado.id;
    const codigo = this.pedidoSeleccionado.codigo ?? id;
    this.procesandoId = id;
    this.chefService.cambiarEstadoPedido(id, 3).subscribe({
      next: () => {
        this.pedidos = this.pedidos.filter(p => p.id !== id);
        this.procesandoId = null;
        this.pedidoSeleccionado = null;
        mostrarAvisoCliente(`Pedido #${codigo} listo`, 'Se avisó al salón y a caja.', 'success', 2600);
        this.cdr.detectChanges();
      },
      error: () => {
        this.procesandoId = null;
        this.pedidoSeleccionado = null;
        mostrarAvisoCliente('No se pudo terminar', 'Intenta de nuevo.', 'error', 3000);
        this.cdr.detectChanges();
      }
    });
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
    this.cerrarModalCompletar();
  }
}
