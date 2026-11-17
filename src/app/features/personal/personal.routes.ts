import { Route } from '@angular/router';
import { inicioPersonal, permitirAreaPersonal } from './acceso/personal-access';

export const personalRoute: Route = {
  path: 'personal',
  children: [
    { path: '', pathMatch: 'full', redirectTo: inicioPersonal },
    {
      path: 'iniciar-sesion',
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
          loadComponent: () => import('./administracion/empleados/administracion-empleados.component').then(m => m.AdministracionEmpleadosComponent),
        },
        {
          path: 'administracion/inventario',
          data: { area: 'administracion' },
          loadComponent: () => import('./administracion/inventario/inventario.component').then(m => m.InventarioComponent),
        },
        {
          path: 'administracion/estadisticas',
          data: { area: 'administracion' },
          loadComponent: () => import('./administracion/estadisticas/estadisticas.component').then(m => m.EstadisticasComponent),
        },
        {
          path: 'administracion/horario',
          data: { area: 'administracion' },
          loadComponent: () => import('./administracion/horario/horario.component').then(m => m.HorarioComponent),
        },
        {
          path: 'salon',
          data: { area: 'salon' },
          loadComponent: () => import('./salon/salon.component').then(m => m.SalonComponent),
        },
        {
          path: 'salon/nuevo-pedido',
          data: { area: 'salon' },
          loadComponent: () => import('./salon/registrar-pedido/registrar-pedido.component').then(m => m.RegistrarPedidoComponent),
        },
        {
          path: 'cocina',
          data: { area: 'cocina' },
          loadComponent: () => import('./cocina/cocina.component').then(m => m.CocinaComponent),
        },
        {
          path: 'caja',
          data: { area: 'caja' },
          loadComponent: () => import('./caja/caja.component').then(m => m.CajaComponent),
        },
        {
          path: 'caja/cobros',
          data: { area: 'caja' },
          loadComponent: () => import('./caja/cobros/cobros.component').then(m => m.CobrosComponent),
        },
        {
          path: 'caja/pedidos',
          data: { area: 'caja' },
          loadComponent: () => import('./caja/lista-pedidos/lista-pedidos.component').then(m => m.ListaPedidosComponent),
        },
        {
          path: 'reparto',
          data: { area: 'reparto' },
          loadComponent: () => import('./reparto/reparto.component').then(m => m.RepartoComponent),
        },
      ],
    },
    { path: '**', redirectTo: inicioPersonal },
  ],
};
