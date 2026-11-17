import { ChangeDetectorRef, Component, DestroyRef, HostListener, OnInit, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DatePipe, DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { Router, RouterLink } from '@angular/router';
import { interval } from 'rxjs';
import { PersonalSidebarComponent } from '../../components/personal-sidebar/personal-sidebar.component';
import { EmpleadoService } from '../../empleado.service';
import { PedidoRealtimeService } from '../../../../core/realtime/pedido-realtime.service';
import { mostrarAvisoCliente } from '../../../cliente/cliente-aviso';
import { CajaService, CierreCaja, CobroCaja, JornadaCaja, MetodoCobro } from '../caja.service';

type Vista = 'turno' | 'jornada';

const FONDO_GUARDADO = 'caja-fondo-inicial';

@Component({
  selector: 'app-cobros-caja',
  standalone: true,
  imports: [DatePipe, DecimalPipe, FormsModule, RouterLink, PersonalSidebarComponent],
  templateUrl: './cobros.component.html',
  styleUrls: ['../../styles/personal-base.css', './cobros.component.css'],
})
export class CobrosComponent implements OnInit {
  private readonly caja = inject(CajaService);
  private readonly empleadoService = inject(EmpleadoService);
  private readonly realtime = inject(PedidoRealtimeService);
  private readonly router = inject(Router);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly destroyRef = inject(DestroyRef);

  readonly metodos: { id: MetodoCobro; nombre: string; icono: string }[] = [
    { id: 'EFECTIVO', nombre: 'Efectivo', icono: 'bi-cash' },
    { id: 'TARJETA', nombre: 'Tarjeta', icono: 'bi-credit-card' },
    { id: 'YAPE', nombre: 'Yape', icono: 'bi-phone' },
    { id: 'PLIN', nombre: 'Plin', icono: 'bi-phone' },
  ];

  datos: JornadaCaja | null = null;
  cierres: CierreCaja[] = [];
  cargando = true;
  errorCarga = false;

  vista: Vista = 'turno';
  filtroMetodo: MetodoCobro | '' = '';
  busqueda = '';

  // Cierre de caja
  panelCierre = false;
  fondoInicial: number | null = null;
  efectivoContado: number | null = null;
  notaCierre = '';
  cerrando = false;
  ultimoCierre: CierreCaja | null = null;

  mostrarModalSesion = false;

  ngOnInit(): void {
    this.cargar();
    // Un cobro hecho en otra pestaña o el cambio de estado de un pedido refrescan la lista.
    this.realtime.escuchar('cajero').pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.cargar(false));
    interval(60_000).pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.cargar(false));
  }

  cargar(mostrarCarga = true) {
    if (mostrarCarga) this.cargando = true;
    this.caja.jornada().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: datos => {
        this.datos = datos;
        this.cargando = false;
        this.errorCarga = false;
        this.cdr.markForCheck();
      },
      error: () => {
        if (mostrarCarga) this.errorCarga = true;
        this.cargando = false;
        this.cdr.markForCheck();
      },
    });
    this.caja.cierres(5).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: cierres => { this.cierres = cierres; this.cdr.markForCheck(); },
      error: () => {},
    });
  }

  // ===== Lista =====
  get cobrosVisibles(): CobroCaja[] {
    const texto = this.busqueda.trim().toLowerCase().replace(/^#/, '');
    return (this.datos?.cobros ?? []).filter(c =>
      (this.vista === 'jornada' || !c.cerrado)
      && (!this.filtroMetodo || c.metodo === this.filtroMetodo)
      && (!texto
        || c.codigo.toLowerCase().includes(texto)
        || (c.comprobante ?? '').toLowerCase().includes(texto)
        || c.cliente.toLowerCase().includes(texto)));
  }

  get cantidadCerrados(): number {
    return (this.datos?.cobros ?? []).filter(c => c.cerrado).length;
  }

  nombreMetodo(id: MetodoCobro): string {
    return this.metodos.find(m => m.id === id)?.nombre ?? id;
  }

  iconoMetodo(id: MetodoCobro): string {
    return this.metodos.find(m => m.id === id)?.icono ?? 'bi-cash';
  }

  get totalDigital(): number {
    const p = this.datos?.turno.porMetodo;
    return p ? (p.TARJETA ?? 0) + (p.YAPE ?? 0) + (p.PLIN ?? 0) : 0;
  }

  // ===== Cierre de caja =====
  abrirCierre() {
    let fondo: number | null = null;
    try { fondo = Number(localStorage.getItem(FONDO_GUARDADO) ?? '') || null; } catch { /* sin almacenamiento */ }
    this.fondoInicial = fondo;
    this.efectivoContado = null;
    this.notaCierre = '';
    this.ultimoCierre = null;
    this.panelCierre = true;
    setTimeout(() => document.getElementById('cierre-contado')?.focus());
  }

  cerrarPanel() {
    if (this.cerrando) return;
    this.panelCierre = false;
  }

  get efectivoEsperado(): number {
    return (Number(this.fondoInicial) || 0) + (this.datos?.turno.porMetodo.EFECTIVO ?? 0);
  }

  get diferencia(): number | null {
    if (this.efectivoContado === null || this.efectivoContado === undefined || `${this.efectivoContado}` === '') return null;
    return Math.round(((Number(this.efectivoContado) || 0) - this.efectivoEsperado) * 100) / 100;
  }

  estadoDiferencia(valor: number | null): 'cuadra' | 'sobra' | 'falta' | '' {
    if (valor === null) return '';
    if (Math.abs(valor) < 0.005) return 'cuadra';
    return valor > 0 ? 'sobra' : 'falta';
  }

  confirmarCierre() {
    if (this.efectivoContado === null || Number(this.efectivoContado) < 0) {
      mostrarAvisoCliente('Falta el efectivo contado', 'Cuenta el dinero en caja e ingrésalo para cerrar.', 'warn', 3200);
      return;
    }
    if ((Number(this.fondoInicial) || 0) < 0) {
      mostrarAvisoCliente('Fondo inicial no válido', 'El fondo inicial no puede ser negativo.', 'warn', 3200);
      return;
    }
    this.cerrando = true;
    try { localStorage.setItem(FONDO_GUARDADO, String(Number(this.fondoInicial) || 0)); } catch { /* sin almacenamiento */ }
    this.caja.cerrarCaja({
      fondoInicial: Number(this.fondoInicial) || 0,
      efectivoContado: Number(this.efectivoContado),
      nota: this.notaCierre.trim(),
    }).subscribe({
      next: cierre => {
        this.cerrando = false;
        this.ultimoCierre = cierre;
        mostrarAvisoCliente('Caja cerrada', `Turno con ${cierre.cantidad} cobros por S/ ${cierre.total.toFixed(2)}.`, 'success', 3500);
        this.cargar(false);
        this.cdr.markForCheck();
      },
      error: (error: HttpErrorResponse) => {
        this.cerrando = false;
        mostrarAvisoCliente('No se pudo cerrar la caja', error.error?.mensaje || 'Intenta de nuevo.', 'error', 4000);
        this.cdr.markForCheck();
      },
    });
  }

  imprimirCierre() {
    window.print();
  }

  // ===== Sesión =====
  CerrarSesion(event?: Event) {
    event?.preventDefault();
    this.mostrarModalSesion = true;
  }

  confirmarCerrarSesion() {
    this.empleadoService.logout();
    this.mostrarModalSesion = false;
    void this.router.navigate(['/personal/iniciar-sesion']);
  }

  @HostListener('document:keydown.escape')
  alPresionarEscape() {
    if (this.mostrarModalSesion) this.mostrarModalSesion = false;
    else this.cerrarPanel();
  }
}
