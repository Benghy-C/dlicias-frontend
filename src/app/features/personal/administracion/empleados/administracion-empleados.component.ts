import { ChangeDetectorRef, Component, HostListener, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { EmpleadoAdministrado } from '../models/empleado-administrado.model';
import { Rol } from '../models/rol.model';
import { AdministracionService } from '../administracion.service';
import { EditarEmpleadoComponent } from './editar-empleado/editar-empleado.component';
import { EmpleadoService } from '../../empleado.service';
import { PersonalSidebarComponent } from '../../components/personal-sidebar/personal-sidebar.component';
import { mostrarAvisoCliente } from '../../../cliente/cliente-aviso';

type FiltroEstado = '' | 'en-linea' | 'desconectado';
type Confirmacion = { tipo: 'eliminar'; empleado: EmpleadoAdministrado } | { tipo: 'cerrar-sesion' };

const CONTRASENA_SEGURA = /(?=.*\d)(?=.*[\W_]).{8,}/;

@Component({
  selector: 'app-gerente',
  standalone: true,
  imports: [FormsModule, MatDialogModule, PersonalSidebarComponent],
  templateUrl: './administracion-empleados.component.html',
  styleUrls: ['../../styles/personal-base.css', './administracion-empleados.component.css'],
})
export class AdministracionEmpleadosComponent implements OnInit {
  listaEmpleados: EmpleadoAdministrado[] = [];
  roles: Rol[] = [];
  cargando = true;
  errorCarga = false;

  // Búsqueda y filtros
  busqueda = '';
  filtroRol = '';
  filtroEstado: FiltroEstado = '';

  // Panel de nuevo empleado
  panelNuevoAbierto = false;
  nuevoEmpleado: EmpleadoAdministrado = this.empleadoVacio();
  ocultarPassword = true;
  intentoGuardar = false;
  guardando = false;
  errorNuevo = '';

  // Confirmaciones
  confirmacion: Confirmacion | null = null;
  procesando = false;

  // Validación del administrador antes de editar
  empleadoParaEditar: EmpleadoAdministrado | null = null;
  adminPasswordInput = '';
  ocultarPasswordAdmin = true;
  adminError = '';
  validandoAdmin = false;

  private readonly usuarioActual = sessionStorage.getItem('usuarioLogin') ?? '';

  constructor(
    private readonly router: Router,
    private readonly empleadoService: EmpleadoService,
    private readonly gerenteService: AdministracionService,
    private readonly dialog: MatDialog,
    private readonly cdRef: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    this.listarEmpleado();
    this.cargarRol();
  }

  // ===== Datos =====
  listarEmpleado(): void {
    this.gerenteService.listarEmpleados().subscribe({
      next: (data) => {
        this.listaEmpleados = data.filter(emp => emp.usuarioLogin !== 'sistema');
        this.cargando = false;
        this.errorCarga = false;
        this.cdRef.detectChanges();
      },
      error: (err) => {
        console.error('Error al listar empleados', err);
        this.cargando = false;
        this.errorCarga = true;
        this.cdRef.detectChanges();
      }
    });
  }

  cargarRol(): void {
    this.gerenteService.listarRoles().subscribe({
      next: (data) => {
        const rolesUnicos = new Map<string, Rol>();
        data
          .filter(r => r.idRol !== 1 && (r.nombreRol || '').trim().toLowerCase() !== 'sistema')
          .forEach(rol => {
            const nombre = (rol.nombreRol || '').trim().toLowerCase();
            if (nombre && !rolesUnicos.has(nombre)) rolesUnicos.set(nombre, rol);
          });
        this.roles = Array.from(rolesUnicos.values());
        this.cdRef.detectChanges();
      },
      error: (err) => console.error('Error al cargar roles', err)
    });
  }

  // ===== Vista =====
  get empleadosFiltrados(): EmpleadoAdministrado[] {
    const texto = this.normalizar(this.busqueda);
    return this.listaEmpleados.filter(emp => {
      const coincideTexto = !texto || this.normalizar(`${emp.nombre} ${emp.apellido} ${emp.usuarioLogin}`).includes(texto);
      const coincideRol = !this.filtroRol || emp.rol?.nombreRol === this.filtroRol;
      const coincideEstado = !this.filtroEstado || (this.filtroEstado === 'en-linea') === this.estaEnLinea(emp);
      return coincideTexto && coincideRol && coincideEstado;
    });
  }

  get hayFiltros(): boolean {
    return !!(this.busqueda || this.filtroRol || this.filtroEstado);
  }

  get totalEnLinea(): number {
    return this.listaEmpleados.filter(emp => this.estaEnLinea(emp)).length;
  }

  get totalCargos(): number {
    return new Set(this.listaEmpleados.map(emp => emp.rol?.nombreRol).filter(Boolean)).size;
  }

  limpiarFiltros() {
    this.busqueda = '';
    this.filtroRol = '';
    this.filtroEstado = '';
  }

  estaEnLinea(emp: EmpleadoAdministrado): boolean {
    return emp.estado?.nombreEstadoEmpleado === 'Activo';
  }

  esUsuarioActual(emp: EmpleadoAdministrado): boolean {
    return !!emp.usuarioLogin && emp.usuarioLogin === this.usuarioActual;
  }

  puedeEliminar(emp: EmpleadoAdministrado): boolean {
    return !this.esUsuarioActual(emp) && emp.usuarioLogin !== 'ChefPrincipal';
  }

  iniciales(emp: EmpleadoAdministrado): string {
    const letras = `${emp.nombre?.trim()[0] ?? ''}${emp.apellido?.trim()[0] ?? ''}`;
    return (letras || emp.usuarioLogin?.slice(0, 2) || '?').toUpperCase();
  }

  claseRol(nombreRol?: string): string {
    const rol = this.normalizar(nombreRol ?? '').replace(/\s+/g, '-');
    return ['administrador', 'mesero', 'chef', 'cajero', 'delivery'].includes(rol) ? 'rol-' + rol : 'rol-otro';
  }

  compararRoles(a: Rol | null, b: Rol | null): boolean {
    return a?.idRol === b?.idRol;
  }

  // ===== Nuevo empleado =====
  abrirPanelNuevo() {
    this.nuevoEmpleado = this.empleadoVacio();
    this.ocultarPassword = true;
    this.intentoGuardar = false;
    this.errorNuevo = '';
    this.panelNuevoAbierto = true;
    setTimeout(() => document.getElementById('nuevo-nombre')?.focus());
  }

  cerrarPanelNuevo() {
    if (this.guardando) return;
    this.panelNuevoAbierto = false;
  }

  get contrasenaNuevaValida(): boolean {
    return CONTRASENA_SEGURA.test(this.nuevoEmpleado.contrasenaHash ?? '');
  }

  crearEmpleado(): void {
    if (this.guardando) return;
    this.intentoGuardar = true;
    this.errorNuevo = '';

    const { nombre, apellido, usuarioLogin, rol } = this.nuevoEmpleado;
    if (!nombre?.trim() || !apellido?.trim() || !usuarioLogin?.trim() || !rol || !this.nuevoEmpleado.contrasenaHash) {
      this.errorNuevo = 'Completa todos los campos.';
      return;
    }
    if (!this.contrasenaNuevaValida) {
      this.errorNuevo = 'La contraseña necesita al menos 8 caracteres, un número y un símbolo.';
      return;
    }
    if (this.listaEmpleados.some(emp => emp.usuarioLogin?.toLowerCase() === usuarioLogin.trim().toLowerCase())) {
      this.errorNuevo = 'Ese usuario ya existe. Elige otro.';
      return;
    }

    this.guardando = true;
    const empleado = { ...this.nuevoEmpleado, nombre: nombre.trim(), apellido: apellido.trim(), usuarioLogin: usuarioLogin.trim() };
    this.gerenteService.crearEmpleados(empleado).subscribe({
      next: () => {
        this.guardando = false;
        this.panelNuevoAbierto = false;
        mostrarAvisoCliente('Empleado registrado', `${empleado.nombre} ya puede iniciar sesión.`, 'success', 2800);
        this.listarEmpleado();
      },
      error: (err) => {
        console.error('Error al crear empleado', err);
        this.guardando = false;
        this.errorNuevo = err.status === 409
          ? 'Ese usuario ya existe. Elige otro.'
          : 'No se pudo registrar el empleado. Intenta de nuevo.';
        this.cdRef.detectChanges();
      }
    });
  }

  // ===== Editar (con validación del administrador) =====
  editarEmpleado(empleado: EmpleadoAdministrado): void {
    this.empleadoParaEditar = empleado;
    this.adminPasswordInput = '';
    this.ocultarPasswordAdmin = true;
    this.adminError = '';
    setTimeout(() => document.getElementById('admin-password')?.focus());
  }

  cancelarValidacionAdmin() {
    if (this.validandoAdmin) return;
    this.empleadoParaEditar = null;
  }

  validarAdminYEditar() {
    if (this.validandoAdmin) return;
    if (!this.adminPasswordInput) {
      this.adminError = 'Ingresa tu contraseña.';
      return;
    }

    this.validandoAdmin = true;
    this.adminError = '';
    this.gerenteService.validarAdmin(this.usuarioActual, this.adminPasswordInput).subscribe({
      next: (ok) => {
        this.validandoAdmin = false;
        if (!ok) {
          this.adminError = 'La contraseña no es correcta.';
          this.cdRef.detectChanges();
          return;
        }
        const empleado = this.empleadoParaEditar;
        this.empleadoParaEditar = null;
        this.adminPasswordInput = '';
        this.cdRef.detectChanges();

        const dialogRef = this.dialog.open(EditarEmpleadoComponent, {
          width: '640px',
          maxWidth: 'calc(100vw - 32px)',
          panelClass: 'dl-dialog',
          autoFocus: 'first-tabbable',
          data: { empleado },
        });
        dialogRef.afterClosed().subscribe(resultado => {
          if (resultado === 'guardado') {
            mostrarAvisoCliente('Cambios guardados', '', 'success', 2400);
            this.listarEmpleado();
          }
        });
      },
      error: (err) => {
        console.error('Error al validar administrador', err);
        this.validandoAdmin = false;
        this.adminError = 'No se pudo validar. Intenta de nuevo.';
        this.cdRef.detectChanges();
      },
    });
  }

  // ===== Confirmaciones =====
  eliminarEmpleado(empleado: EmpleadoAdministrado): void {
    if (!empleado.idEmpleado || !this.puedeEliminar(empleado)) return;
    this.confirmacion = { tipo: 'eliminar', empleado };
  }

  CerrarSesion(event?: Event) {
    event?.preventDefault();
    this.confirmacion = { tipo: 'cerrar-sesion' };
  }

  cerrarConfirmacion() {
    if (this.procesando) return;
    this.confirmacion = null;
  }

  confirmar() {
    const accion = this.confirmacion;
    if (!accion || this.procesando) return;

    if (accion.tipo === 'cerrar-sesion') {
      this.empleadoService.logout();
      this.confirmacion = null;
      void this.router.navigate(['/personal/iniciar-sesion']);
      return;
    }

    this.procesando = true;
    this.gerenteService.eliminarEmpleados(accion.empleado.idEmpleado!).subscribe({
      next: () => {
        this.procesando = false;
        this.confirmacion = null;
        mostrarAvisoCliente('Empleado eliminado', '', 'success', 2400);
        this.listarEmpleado();
      },
      error: (err) => {
        console.error('Error al eliminar empleado', err);
        this.procesando = false;
        this.confirmacion = null;
        mostrarAvisoCliente('No se pudo eliminar', 'Puede tener pedidos asociados. Intenta de nuevo.', 'error', 3200);
        this.cdRef.detectChanges();
      }
    });
  }

  @HostListener('document:keydown.escape')
  alPresionarEscape() {
    if (this.confirmacion) this.cerrarConfirmacion();
    else if (this.empleadoParaEditar) this.cancelarValidacionAdmin();
    else if (this.panelNuevoAbierto) this.cerrarPanelNuevo();
  }

  private empleadoVacio(): EmpleadoAdministrado {
    return { nombre: '', apellido: '', usuarioLogin: '', contrasenaHash: '', rol: null };
  }

  private normalizar(texto: string): string {
    return texto.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
  }
}
