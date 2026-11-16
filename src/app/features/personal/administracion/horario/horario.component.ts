import { ChangeDetectorRef, Component, DestroyRef, HostListener, OnInit, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { HttpErrorResponse } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { Observable, interval } from 'rxjs';
import { PersonalSidebarComponent } from '../../components/personal-sidebar/personal-sidebar.component';
import { SelectorFechaDirective } from '../../../../shared/directives/selector-fecha.directive';
import { EmpleadoService } from '../../empleado.service';
import { mostrarAvisoCliente } from '../../../cliente/cliente-aviso';
import { ConfiguracionHorario, DiaEspecial, DiaSemana, HorarioAdminService } from './horario-admin.service';

type OpcionPausa = { minutos: number | null; texto: string };

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];

@Component({
  selector: 'app-horario-admin',
  standalone: true,
  imports: [FormsModule, PersonalSidebarComponent, SelectorFechaDirective],
  templateUrl: './horario.component.html',
  styleUrls: ['../../styles/personal-base.css', './horario.component.css'],
})
export class HorarioComponent implements OnInit {
  private readonly servicio = inject(HorarioAdminService);
  private readonly empleadoService = inject(EmpleadoService);
  private readonly router = inject(Router);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly destroyRef = inject(DestroyRef);

  readonly opcionesPausa: OpcionPausa[] = [
    { minutos: 30, texto: '30 min' },
    { minutos: 60, texto: '1 hora' },
    { minutos: 120, texto: '2 horas' },
    { minutos: null, texto: 'Hasta reanudar' },
  ];

  config: ConfiguracionHorario | null = null;
  cargando = true;
  errorCarga = false;

  // Semana
  semana: DiaSemana[] = [];
  private semanaGuardada = '';
  guardandoSemana = false;
  errorSemana = '';

  // Pausa
  pausaElegida: OpcionPausa = this.opcionesPausa[0];
  motivoPausa = '';
  procesandoPausa = false;

  // Días especiales
  nuevoEspecial = this.especialVacio();
  guardandoEspecial = false;
  errorEspecial = '';
  eliminando: string | null = null;
  readonly hoy = this.fechaLocal(new Date());

  mostrarModalCerrar = false;

  ngOnInit(): void {
    this.cargar();
    // El estado cambia solo con la hora (abre, cierra, vence la pausa): se refresca cada minuto.
    interval(60_000).pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.cargar(false));
  }

  cargar(mostrarCarga = true) {
    if (mostrarCarga) this.cargando = true;
    this.servicio.obtener().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: config => {
        // Al refrescar solo, no se pisan los cambios de la semana que aún no se guardaron.
        this.aplicar(config, mostrarCarga || !this.semanaModificada);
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
  }

  private aplicar(config: ConfiguracionHorario, incluirSemana = true) {
    this.config = config;
    if (incluirSemana) {
      this.semana = config.dias.map(d => ({ ...d }));
      this.semanaGuardada = JSON.stringify(this.semana);
    }
  }

  // ===== Estado =====
  get estadoClase(): 'abierto' | 'pausa' | 'cerrado' {
    const e = this.config?.estado;
    if (e?.pausado) return 'pausa';
    return e?.abierto ? 'abierto' : 'cerrado';
  }

  get estadoTitulo(): string {
    switch (this.estadoClase) {
      case 'abierto': return 'Abierto · recibiendo pedidos';
      case 'pausa': return 'Pedidos web en pausa';
      default: return 'Cerrado';
    }
  }

  // ===== Semana =====
  get semanaModificada(): boolean {
    return JSON.stringify(this.semana) !== this.semanaGuardada;
  }

  cruzaMedianoche(dia: DiaSemana): boolean {
    // Cerrar a las 12:00 a. m. es lo normal y no hace falta marcarlo; solo se avisa si sigue de madrugada.
    return dia.abierto && !!dia.apertura && !!dia.cierre && dia.cierre !== '00:00' && dia.cierre <= dia.apertura;
  }

  copiarATodos(origen: DiaSemana) {
    this.semana = this.semana.map(d => ({ ...d, abierto: origen.abierto, apertura: origen.apertura, cierre: origen.cierre }));
    this.errorSemana = '';
  }

  descartarSemana() {
    this.semana = JSON.parse(this.semanaGuardada);
    this.errorSemana = '';
  }

  guardarSemana() {
    const invalido = this.semana.find(d => d.abierto && (!d.apertura || !d.cierre || d.apertura === d.cierre));
    if (invalido) {
      this.errorSemana = `Revisa el ${invalido.nombre}: la apertura y el cierre deben ser horas distintas.`;
      return;
    }
    this.errorSemana = '';
    this.guardandoSemana = true;
    this.ejecutar(this.servicio.guardarSemana(this.semana), () => {
      this.guardandoSemana = false;
    }, 'Horario guardado', 'La carta ya muestra el nuevo horario.', mensaje => this.errorSemana = mensaje);
  }

  // ===== Pausa =====
  /** Con el local cerrado por horario no hace falta pausar (en modo pruebas sí se permite). */
  get puedePausar(): boolean {
    const estado = this.config?.estado;
    return !!estado && (estado.abierto || !estado.validado);
  }

  pausar() {
    this.procesandoPausa = true;
    const opcion = this.pausaElegida;
    this.ejecutar(this.servicio.pausar(opcion.minutos, this.motivoPausa.trim()), () => {
      this.procesandoPausa = false;
      this.motivoPausa = '';
    }, 'Pedidos web en pausa', opcion.minutos ? `Se reanudan solos en ${opcion.texto}.` : 'Reanúdalos cuando estés listo.');
  }

  reanudar() {
    this.procesandoPausa = true;
    this.ejecutar(this.servicio.reanudar(), () => {
      this.procesandoPausa = false;
    }, 'Pedidos reanudados', 'Los clientes ya pueden pedir por la web.');
  }

  get pausaHastaTexto(): string {
    const pausa = this.config?.pausa;
    if (!pausa?.activa) return '';
    if (pausa.indefinida || !pausa.hasta) return 'hasta que la reanudes';
    return 'hasta las ' + new Date(pausa.hasta).toLocaleTimeString('es-PE', { hour: 'numeric', minute: '2-digit' });
  }

  // ===== Días especiales =====
  private especialVacio(): DiaEspecial {
    return { fecha: '', cerrado: true, apertura: '18:00', cierre: '00:00', motivo: '' };
  }

  guardarEspecial() {
    const e = this.nuevoEspecial;
    if (!e.fecha) { this.errorEspecial = 'Elige una fecha.'; return; }
    if (e.fecha < this.hoy) { this.errorEspecial = 'La fecha ya pasó.'; return; }
    if (!e.cerrado && (!e.apertura || !e.cierre || e.apertura === e.cierre)) {
      this.errorEspecial = 'La apertura y el cierre deben ser horas distintas.';
      return;
    }
    this.errorEspecial = '';
    this.guardandoEspecial = true;
    const datos: DiaEspecial = {
      fecha: e.fecha,
      cerrado: e.cerrado,
      apertura: e.cerrado ? null : e.apertura,
      cierre: e.cerrado ? null : e.cierre,
      motivo: e.motivo?.trim() || null,
    };
    this.ejecutar(this.servicio.guardarEspecial(datos), () => {
      this.guardandoEspecial = false;
      this.nuevoEspecial = this.especialVacio();
    }, 'Día especial guardado', this.fechaLarga(datos.fecha), mensaje => this.errorEspecial = mensaje);
  }

  eliminarEspecial(especial: DiaEspecial) {
    this.eliminando = especial.fecha;
    this.ejecutar(this.servicio.eliminarEspecial(especial.fecha), () => {
      this.eliminando = null;
    }, 'Día especial quitado', `${this.fechaLarga(especial.fecha)} vuelve a su horario normal.`);
  }

  fechaLarga(fecha: string): string {
    const [a, m, d] = fecha.split('-').map(Number);
    const dia = new Date(a, m - 1, d);
    const texto = `${DIAS[dia.getDay()]} ${d} de ${MESES[m - 1]}`;
    return texto.charAt(0).toUpperCase() + texto.slice(1);
  }

  hora(valor: string | null): string {
    if (!valor) return '';
    const [h, m] = valor.split(':').map(Number);
    const sufijo = h < 12 ? 'a. m.' : 'p. m.';
    return `${h % 12 === 0 ? 12 : h % 12}:${String(m).padStart(2, '0')} ${sufijo}`;
  }

  private fechaLocal(fecha: Date): string {
    return `${fecha.getFullYear()}-${String(fecha.getMonth() + 1).padStart(2, '0')}-${String(fecha.getDate()).padStart(2, '0')}`;
  }

  /** Envía un cambio, aplica la configuración que devuelve el backend y avisa del resultado. */
  private ejecutar(peticion: Observable<ConfiguracionHorario>, fin: () => void, titulo: string, detalle: string,
      alFallar?: (mensaje: string) => void) {
    peticion.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: config => {
        fin();
        this.aplicar(config);
        mostrarAvisoCliente(titulo, detalle, 'success', 3000);
        this.cdr.markForCheck();
      },
      error: (error: HttpErrorResponse) => {
        fin();
        const mensaje = error.error?.mensaje || 'No se pudo guardar. Intenta de nuevo.';
        if (alFallar) alFallar(mensaje);
        else mostrarAvisoCliente('No se pudo completar', mensaje, 'error', 3500);
        this.cdr.markForCheck();
      },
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
  }
}
