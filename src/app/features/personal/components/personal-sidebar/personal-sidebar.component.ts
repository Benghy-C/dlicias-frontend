import { Component, EventEmitter, Output } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { areaPersonal } from '../../acceso/personal-access';

interface EnlacePersonal {
  ruta: string;
  icono: string;
  texto: string;
}

// Secciones del menú según el área del rol que inició sesión.
const MENU_POR_AREA: Record<string, { titulo: string; enlaces: EnlacePersonal[] }> = {
  administracion: {
    titulo: 'Administración',
    enlaces: [
      { ruta: '/personal/administracion/estadisticas', icono: 'bi-graph-up-arrow', texto: 'Ganancias' },
      { ruta: '/personal/administracion/empleados', icono: 'bi-people', texto: 'Empleados' },
      { ruta: '/personal/administracion/inventario', icono: 'bi-box-seam', texto: 'Inventario' },
      { ruta: '/personal/administracion/horario', icono: 'bi-clock', texto: 'Horario' },
    ],
  },
  salon: {
    titulo: 'Salón',
    enlaces: [
      { ruta: '/personal/salon', icono: 'bi-list-check', texto: 'Pedidos' },
      { ruta: '/personal/salon/nuevo-pedido', icono: 'bi-plus-circle', texto: 'Nuevo pedido' },
    ],
  },
  cocina: {
    titulo: 'Cocina',
    enlaces: [{ ruta: '/personal/cocina', icono: 'bi-fire', texto: 'Comandas' }],
  },
  caja: {
    titulo: 'Caja',
    enlaces: [
      { ruta: '/personal/caja/pedidos', icono: 'bi-list-check', texto: 'Pedidos' },
      { ruta: '/personal/caja', icono: 'bi-receipt', texto: 'Cobrar' },
    ],
  },
  reparto: {
    titulo: 'Reparto',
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

  private readonly menu = MENU_POR_AREA[areaPersonal() ?? ''] ?? { titulo: 'Personal', enlaces: [] };
  readonly titulo = this.menu.titulo;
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
