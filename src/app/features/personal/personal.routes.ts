import { Route } from '@angular/router';
import { inicioPersonal, permitirAreaPersonal } from './acceso/personal-access';

export const personalRoute: Route = {
  path: 'personal',
  children: [
    { path: '', pathMatch: 'full', redirectTo: inicioPersonal },
    {
      path: 'iniciar-sesion',
      title: 'Acceso del personal | D’licias Fast Food',
      loadComponent: () => import('./acceso/acceso-personal.component').then(m => m.AccesoPersonalComponent),
    },
    {
      path: '',
      canActivateChild: [permitirAreaPersonal],
      children: [
        { path: 'administracion', pathMatch: 'full', redirectTo: 'administracion/empleados' },
        {
          path: 'administracion/empleados',
          data: { area: 'administracion' },
          title: 'Administración | D’licias Fast Food',
          loadComponent: () => import('./administracion/empleados/administracion-empleados.component').then(m => m.AdministracionEmpleadosComponent),
        },
        {
          path: 'administracion/inventario',
          data: { area: 'administracion' },
          title: 'Administración | D’licias Fast Food',
          loadComponent: () => import('./administracion/inventario/inventario.component').then(m => m.InventarioComponent),
        },
        {
          path: 'administracion/estadisticas',
          data: { area: 'administracion' },
          title: 'Administración | D’licias Fast Food',
          loadComponent: () => import('./administracion/estadisticas/estadisticas.component').then(m => m.EstadisticasComponent),
        },
        {
          path: 'administracion/horario',
          data: { area: 'administracion' },
          title: 'Administración | D’licias Fast Food',
          loadComponent: () => import('./administracion/horario/horario.component').then(m => m.HorarioComponent),
        },
        {
          path: 'salon',
          data: { area: 'salon' },
          title: 'Salón | D’licias Fast Food',
          loadComponent: () => import('./salon/salon.component').then(m => m.SalonComponent),
        },
        {
          path: 'salon/nuevo-pedido',
          data: { area: 'salon' },
          title: 'Salón | D’licias Fast Food',
          loadComponent: () => import('./salon/registrar-pedido/registrar-pedido.component').then(m => m.RegistrarPedidoComponent),
        },
        {
          path: 'cocina',
          data: { area: 'cocina' },
          title: 'Cocina | D’licias Fast Food',
          loadComponent: () => import('./cocina/cocina.component').then(m => m.CocinaComponent),
        },
        {
          path: 'caja',
          data: { area: 'caja' },
          title: 'Caja | D’licias Fast Food',
          loadComponent: () => import('./caja/caja.component').then(m => m.CajaComponent),
        },
        {
          path: 'caja/cobros',
          data: { area: 'caja' },
          title: 'Caja | D’licias Fast Food',
          loadComponent: () => import('./caja/cobros/cobros.component').then(m => m.CobrosComponent),
        },
        {
          path: 'caja/pedidos',
          data: { area: 'caja' },
          title: 'Caja | D’licias Fast Food',
          loadComponent: () => import('./caja/lista-pedidos/lista-pedidos.component').then(m => m.ListaPedidosComponent),
        },
        {
          path: 'reparto',
          data: { area: 'reparto' },
          title: 'Reparto | D’licias Fast Food',
          loadComponent: () => import('./reparto/reparto.component').then(m => m.RepartoComponent),
        },
      ],
    },
    { path: '**', redirectTo: inicioPersonal },
  ],
};
