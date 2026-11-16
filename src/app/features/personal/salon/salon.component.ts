import { DatePipe, DecimalPipe } from '@angular/common';
import { Component, OnInit, OnDestroy, ChangeDetectorRef, HostListener } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { Subscription } from 'rxjs';
import { SalonService } from './salon.service';
import { EmpleadoService } from '../empleado.service';
import { PedidoRealtimeService } from '../../../core/realtime/pedido-realtime.service';
import { PersonalSidebarComponent } from '../components/personal-sidebar/personal-sidebar.component';
import { mostrarAvisoCliente } from '../../cliente/cliente-aviso';

@Component({
  selector: 'app-mesero',
  standalone: true,
  imports: [DatePipe, DecimalPipe, FormsModule, RouterLink, PersonalSidebarComponent],
  templateUrl: './salon.component.html',
  styleUrls: ['../styles/personal-base.css', './salon.component.css'],
})
export class SalonComponent implements OnInit, OnDestroy {
  pedidosTodos: any[] = [];
  pedidosVisuales: any[] = [];
  isLoading = true;
  idsOcultos: Set<number> = new Set();
  idPedidoBuscar: number | null = null;
  buscando = false;
  ordenInvertido = false;

  mostrarModalCerrar = false;

  private readonly subs = new Subscription();

  constructor(
    private readonly router: Router,
    private readonly meseroService: SalonService,
    private readonly empleadoService: EmpleadoService,
    private readonly pedidoRealtime: PedidoRealtimeService,
    private readonly cd: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    this.idsOcultos = this.meseroService.getIdsOcultos();
    this.cargarTodosLosPedidos();

    this.subs.add(this.meseroService.notificacion$.subscribe((noti: any) => {
      mostrarAvisoCliente('Pedido listo', noti.mensaje, 'success', 5000);
    }));
    this.subs.add(this.pedidoRealtime.escuchar('mesero').subscribe(() => this.cargarTodosLosPedidos(false)));
  }

  ngOnDestroy(): void {
    this.subs.unsubscribe();
  }

  // ===== Datos =====
  private get pedidosLocalesActivos(): any[] {
    return this.pedidosTodos.filter(p => p.cliente?.id === 1 && p.estado?.id !== 4 && p.estado?.id !== 5);
  }

  contar(estado: number): number {
    return this.pedidosLocalesActivos.filter(p => p.estado?.id === estado).length;
  }

  get hayOcultos(): boolean {
    return this.pedidosLocalesActivos.some(p => this.idsOcultos.has(p.id));
  }

  cargarTodosLosPedidos(mostrarCarga = true) {
    if (mostrarCarga) this.isLoading = true;
    this.meseroService.listarTodosLosPedidos().subscribe({
      next: (data) => {
        this.pedidosTodos = data || [];
        this.actualizarVista();
        this.isLoading = false;
        this.cd.detectChanges();
      },
      error: (err) => {
        console.error('Error cargando pedidos:', err);
        this.isLoading = false;
        this.cd.detectChanges();
      },
    });
  }

  actualizarVista() {
    if (this.buscando) return;
    const filtrados = this.pedidosLocalesActivos
      .filter(p => !this.idsOcultos.has(p.id))
      .sort((a, b) => {
        const diferencia = (a.estado?.id || 99) - (b.estado?.id || 99);
        return diferencia || b.id - a.id;
      });
    if (this.ordenInvertido) filtrados.reverse();
    this.pedidosVisuales = filtrados;
  }

  ocultarPedido(id: number) {
    this.meseroService.agregarIdOculto(id);
    this.actualizarVista();
  }

  limpiarListos() {
    this.pedidosLocalesActivos.filter(p => p.estado?.id === 3).forEach(p => this.meseroService.agregarIdOculto(p.id));
    this.actualizarVista();
  }

  verTodos() {
    this.meseroService.limpiarIdsOcultos();
    this.idsOcultos.clear();
    this.cancelarBusqueda();
  }

  RegresarOrden() {
    this.ordenInvertido = !this.ordenInvertido;
    this.actualizarVista();
  }

  buscarPedido(): void {
    const numero = Number(this.idPedidoBuscar);
    if (!numero || numero <= 0) {
      this.cancelarBusqueda();
      return;
    }
    // Busca por el número del día (el mismo que ve la cocina y el cliente).
    const encontrado = this.pedidosTodos.find(p => p.numeroDia === numero && p.cliente?.id === 1);
    if (encontrado) {
      this.buscando = true;
      this.pedidosVisuales = [encontrado];
    } else {
      mostrarAvisoCliente('Pedido no encontrado', `Hoy no hay un pedido del salón con el número #${String(numero).padStart(3, '0')}.`, 'warn', 3000);
    }
  }

  cancelarBusqueda() {
    this.idPedidoBuscar = null;
    this.buscando = false;
    this.actualizarVista();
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
  }
}
