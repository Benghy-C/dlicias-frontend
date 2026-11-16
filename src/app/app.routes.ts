import { inject } from '@angular/core';
import { RedirectFunction, Router, Routes } from '@angular/router';
import { clienteRoutes } from './features/cliente/cliente.routes';
import { personalRoute } from './features/personal/personal.routes';
import { ACCESO_PERSONAL } from './features/personal/acceso/personal-access';

const rutasAnteriores = [
  ['menu', '/'],
  ['ini-cliente', '/iniciar-sesion'],
  ['registrar', '/crear-cuenta'],
  ['infocliente', '/mi-cuenta'],
  ['historial', '/mis-pedidos'],
  ['ini-empleado', ACCESO_PERSONAL],
  ['empleado', ACCESO_PERSONAL],
  ['gerente', '/personal/administracion/empleados'],
  ['estadisticas', '/personal/administracion/estadisticas'],
  ['inventario', '/personal/administracion/inventario'],
  ['cajero', '/personal/caja'],
  ['lista-pedidos', '/personal/caja/pedidos'],
  ['chef', '/personal/cocina'],
  ['mesero', '/personal/salon'],
  ['registrarMesero', '/personal/salon/nuevo-pedido'],
  ['delivery', '/personal/reparto'],
];

function redirigirA(destino: string): RedirectFunction {
  return ({ queryParams, fragment }) => inject(Router).createUrlTree([destino], { queryParams, fragment: fragment ?? undefined });
}

export const routes: Routes = [
  ...clienteRoutes,
  personalRoute,
  ...rutasAnteriores.map(([path, destino]) => ({ path, pathMatch: 'full' as const, redirectTo: redirigirA(destino) })),
  { path: '**', redirectTo: '' },
];
