import { inject } from '@angular/core';
import { CanActivateChildFn, PRIMARY_OUTLET, RedirectFunction, Router } from '@angular/router';

export const ACCESO_PERSONAL = '/personal/iniciar-sesion';

export function limpiarSesionPersonal(): void {
  for (const clave of ['token', 'usuarioLogin', 'rolEmpleado', 'idEmpleado', 'idPedidoACobrar']) {
    sessionStorage.removeItem(clave);
  }
}

const areaPorRol = new Map([
  ['administrador', 'administracion'],
  ['gerente', 'administracion'],
  ['mesero', 'salon'],
  ['chef', 'cocina'],
  ['cajero', 'caja'],
  ['delivery', 'reparto'],
]);

export function esRutaPersonal(router: Router, url: string): boolean {
  return router.parseUrl(url).root.children[PRIMARY_OUTLET]?.segments[0]?.path === 'personal';
}

export function areaPersonal(): string | undefined {
  try {
    const token = sessionStorage.getItem('token');
    const payload = token?.split('.')[1];
    if (!payload) return undefined;

    const { exp, rol } = JSON.parse(atob(payload.replaceAll('-', '+').replaceAll('_', '/')));
    if (typeof exp === 'number' && exp * 1000 > Date.now() && typeof rol === 'string') {
      return areaPorRol.get(rol.toLowerCase());
    }
  } catch {
    return undefined;
  }
  return undefined;
}

export const inicioPersonal: RedirectFunction = () => {
  const router = inject(Router);
  const area = areaPersonal();
  return router.parseUrl(area ? '/personal/' + area : ACCESO_PERSONAL);
};

export const permitirAreaPersonal: CanActivateChildFn = route => {
  const router = inject(Router);
  const area = areaPersonal();
  if (!area) return router.parseUrl(ACCESO_PERSONAL);
  return route.data['area'] === area || router.parseUrl('/personal/' + area);
};
