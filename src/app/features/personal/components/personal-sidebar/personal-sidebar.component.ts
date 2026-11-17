import { Component, EventEmitter, Output } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { areaPersonal } from '../../acceso/personal-access';

interface EnlacePersonal {
  ruta: string;
  icono: string;
  texto: string;
}

// Secciones del menú según el área del rol que inició sesión.
/** Cada área tiene su color e ícono para reconocer de un vistazo en qué sistema se está trabajando. */
interface AreaPersonal { titulo: string; icono: string; color: string; fondo: string; enlaces: EnlacePersonal[] }

const MENU_POR_AREA: Record<string, AreaPersonal> = {
  administracion: {
    titulo: 'Administración',
    icono: 'bi-shield-lock-fill',
    color: '#3b302a',
    fondo: '#efeae6',
    enlaces: [
      { ruta: '/personal/administracion/estadisticas', icono: 'bi-graph-up-arrow', texto: 'Ganancias' },
      { ruta: '/personal/administracion/empleados', icono: 'bi-people', texto: 'Empleados' },
      { ruta: '/personal/administracion/inventario', icono: 'bi-box-seam', texto: 'Inventario' },
      { ruta: '/personal/administracion/horario', icono: 'bi-clock', texto: 'Horario' },
    ],
  },
  salon: {
    titulo: 'Salón',
    icono: 'bi-shop',
    color: '#1d5fd1',
    fondo: '#e8f0fe',
    enlaces: [
      { ruta: '/personal/salon', icono: 'bi-list-check', texto: 'Pedidos' },
      { ruta: '/personal/salon/nuevo-pedido', icono: 'bi-plus-circle', texto: 'Nuevo pedido' },
    ],
  },
  cocina: {
    titulo: 'Cocina',
    icono: 'bi-fire',
    color: '#c2410c',
    fondo: '#ffedd5',
    enlaces: [{ ruta: '/personal/cocina', icono: 'bi-fire', texto: 'Comandas' }],
  },
  caja: {
    titulo: 'Caja',
    icono: 'bi-cash-coin',
    color: '#15803d',
    fondo: '#e3f6ea',
    enlaces: [
      { ruta: '/personal/caja/pedidos', icono: 'bi-list-check', texto: 'Pedidos' },
      { ruta: '/personal/caja', icono: 'bi-receipt', texto: 'Cobrar' },
      { ruta: '/personal/caja/cobros', icono: 'bi-journal-check', texto: 'Cobros' },
    ],
  },
  reparto: {
    titulo: 'Reparto',
    icono: 'bi-truck',
    color: '#6d28d9',
    fondo: '#efe8fd',
    enlaces: [{ ruta: '/personal/reparto', icono: 'bi-truck', texto: 'Entregas' }],
  },
};

@Component({
  selector: 'app-personal-sidebar',
  standalone: true,
  imports: [RouterLink, RouterLinkActive],
  templateUrl: './personal-sidebar.component.html',
  styleUrl: './personal-sidebar.component.css',
})
export class PersonalSidebarComponent {
  @Output() cerrarSesion = new EventEmitter<Event>();

  private readonly menu: AreaPersonal = MENU_POR_AREA[areaPersonal() ?? '']
    ?? { titulo: 'Personal', icono: 'bi-person-badge', color: '#3b302a', fondo: '#efeae6', enlaces: [] };
  readonly titulo = this.menu.titulo;
  readonly iconoArea = this.menu.icono;
  readonly colorArea = this.menu.color;
  readonly fondoArea = this.menu.fondo;
  readonly enlaces = this.menu.enlaces;

  readonly usuario = sessionStorage.getItem('usuarioLogin') ?? '';
  readonly rol = sessionStorage.getItem('rolEmpleado') ?? '';

  get iniciales(): string {
    return this.usuario.replace(/[^a-záéíóúñ0-9]/gi, '').slice(0, 2).toUpperCase() || 'D';
  }

  salir(event: Event) {
    event.preventDefault();
    this.cerrarSesion.emit(event);
  }
}
