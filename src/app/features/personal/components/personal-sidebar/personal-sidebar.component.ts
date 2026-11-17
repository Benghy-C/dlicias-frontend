import { Component, EventEmitter, Output } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { areaPersonal } from '../../acceso/personal-access';

interface EnlacePersonal {
  ruta: string;
  icono: string;
  texto: string;
}

// Secciones del menú según el área del rol que inició sesión.
/** Cada área tiene su ícono; todas usan los colores de la marca. */
interface AreaPersonal { titulo: string; icono: string; enlaces: EnlacePersonal[] }

const MENU_POR_AREA: Record<string, AreaPersonal> = {
  administracion: {
    titulo: 'Administración',
    icono: 'bi-shield-lock-fill',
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
    enlaces: [
      { ruta: '/personal/salon', icono: 'bi-list-check', texto: 'Pedidos' },
      { ruta: '/personal/salon/nuevo-pedido', icono: 'bi-plus-circle', texto: 'Nuevo pedido' },
    ],
  },
  cocina: {
    titulo: 'Cocina',
    icono: 'bi-fire',
    enlaces: [{ ruta: '/personal/cocina', icono: 'bi-fire', texto: 'Comandas' }],
  },
  caja: {
    titulo: 'Caja',
    icono: 'bi-cash-coin',
    enlaces: [
      { ruta: '/personal/caja/pedidos', icono: 'bi-list-check', texto: 'Pedidos' },
      { ruta: '/personal/caja', icono: 'bi-receipt', texto: 'Cobrar' },
      { ruta: '/personal/caja/cobros', icono: 'bi-journal-check', texto: 'Cobros' },
    ],
  },
  reparto: {
    titulo: 'Reparto',
    icono: 'bi-truck',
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
    ?? { titulo: 'Personal', icono: 'bi-person-badge', enlaces: [] };
  readonly titulo = this.menu.titulo;
  readonly iconoArea = this.menu.icono;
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
