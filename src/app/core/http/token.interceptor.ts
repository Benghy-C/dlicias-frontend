import { inject, Injector } from '@angular/core';
import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';
import { ClienteService } from '../../features/cliente/cliente.service';
import { ACCESO_PERSONAL, areaPersonal, esRutaPersonal, limpiarSesionPersonal } from '../../features/personal/acceso/personal-access';

export const tokenInterceptor: HttpInterceptorFn = (req, next) => {
  const router = inject(Router);
  const injector = inject(Injector);
  const url = req.url.toLowerCase();
  if (url.includes('/auth/login') || url.includes('/clientes/login') || url.includes('/empleados/login')) {
    return next(req);
  }

  const rutaActual = () => router.currentNavigation()?.finalUrl?.toString() ?? router.url;
  const personal = esRutaPersonal(router, rutaActual());
  const storage = personal ? sessionStorage : localStorage;
  const token = storage.getItem('token');
  const solicitud = token
    ? req.clone({ setHeaders: { Authorization: `Bearer ${token}` } })
    : req;

  return next(solicitud).pipe(catchError((error: HttpErrorResponse) => {
    if (token && storage.getItem('token') === token) {
      const mismaArea = personal === esRutaPersonal(router, rutaActual());
      if (personal && (error.status === 401 || (error.status === 403 && !areaPersonal()))) {
        limpiarSesionPersonal();
        if (mismaArea) void router.navigateByUrl(ACCESO_PERSONAL);
      } else if (!personal && (error.status === 401 || error.status === 403)) {
        injector.get(ClienteService).logout();
        if (mismaArea) void router.navigate(['/']);
      }
    }
    return throwError(() => error);
  }));
};
