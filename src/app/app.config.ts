import {ApplicationConfig,provideBrowserGlobalErrorListeners,provideZonelessChangeDetection} from '@angular/core';
import { NavigationError, provideRouter, withNavigationErrorHandler } from '@angular/router';
import {provideHttpClient,withInterceptors} from '@angular/common/http';
import { routes } from './app.routes';
import { tokenInterceptor } from './core/http/token.interceptor';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideZonelessChangeDetection(),

    provideRouter(routes, withNavigationErrorHandler(recargarSiHayVersionNueva)),

    provideHttpClient(
      withInterceptors([tokenInterceptor])
    ),
  ],
};

/**
 * Tras publicar una versión nueva, una pestaña que quedó abierta puede pedir pantallas que ya no existen.
 * En ese caso se recarga directo hacia la página a la que iba, una sola vez, en lugar de quedarse trabada.
 */
function recargarSiHayVersionNueva(error: NavigationError): void {
  const mensaje = String((error.error as Error | undefined)?.message ?? error.error ?? '');
  const faltaArchivo = /dynamically imported module|Importing a module script failed|Loading chunk|error loading dynamically/i.test(mensaje);
  if (!faltaArchivo) return;

  const clave = 'recarga-version';
  const ultima = Number(sessionStorage.getItem(clave) ?? 0);
  if (Date.now() - ultima < 10_000) return; // evita recargas en bucle
  sessionStorage.setItem(clave, String(Date.now()));
  window.location.assign(error.url);
}
