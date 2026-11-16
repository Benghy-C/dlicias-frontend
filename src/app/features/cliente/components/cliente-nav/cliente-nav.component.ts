import { Component, ElementRef, computed, inject, output, signal } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { NavigationEnd, Router, RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { filter } from 'rxjs';
import { ClienteService } from '../../cliente.service';
import { CarritoStorage } from '../../carrito/carrito.storage';

@Component({
  selector: 'app-cliente-nav',
  imports: [RouterLink, DecimalPipe],
  templateUrl: './cliente-nav.component.html',
  styleUrl: './cliente-nav.component.css',
  host: {
    '(window:storage)': 'sincronizarCarrito()',
    '(document:click)': 'cerrarMenuFuera($event)',
    '(document:keydown.escape)': 'menuCuenta.set(false)',
  },
})
export class ClienteNavComponent {
  private readonly router = inject(Router);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly clienteService = inject(ClienteService);
  private readonly carritoStorage = inject(CarritoStorage);
  protected readonly cartCount = this.carritoStorage.count;
  protected readonly cartTotal = this.carritoStorage.total;
  protected readonly menuCuenta = signal(false);
  private readonly ruta = signal(this.rutaActual());
  readonly requiereSesion = output<void>();

  /** En el carrito la barra inferior se oculta: esa pantalla tiene su propio botón de pago abajo. */
  protected readonly mostrarBarraInferior = computed(() => this.ruta() !== '/carrito');

  constructor() {
    this.sincronizarCarrito();
    this.router.events.pipe(filter(evento => evento instanceof NavigationEnd), takeUntilDestroyed())
      .subscribe(() => { this.ruta.set(this.rutaActual()); this.menuCuenta.set(false); });
  }

  protected get sesionActiva() {
    return this.clienteService.estaLogueado();
  }

  protected get iniciales(): string {
    try {
      const cliente = JSON.parse(localStorage.getItem('cliente') || '{}');
      const iniciales = `${cliente.nombre?.trim()?.charAt(0) ?? ''}${cliente.apellido?.trim()?.charAt(0) ?? ''}`;
      return iniciales.toUpperCase() || '';
    } catch {
      return '';
    }
  }

  protected get nombre(): string {
    try {
      return JSON.parse(localStorage.getItem('cliente') || '{}').nombre ?? '';
    } catch {
      return '';
    }
  }

  protected sincronizarCarrito() {
    this.carritoStorage.sincronizar();
  }

  protected activa(...rutas: string[]) {
    return rutas.includes(this.ruta());
  }

  protected abrir(event: MouseEvent, ruta: string) {
    if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    this.menuCuenta.set(false);
    if (['/', '/carrito', '/iniciar-sesion'].includes(ruta) || this.clienteService.estaLogueado()) {
      void this.router.navigate([ruta]);
    } else if (this.ruta() === '/') {
      this.requiereSesion.emit();
    } else {
      void this.router.navigate(['/iniciar-sesion']);
    }
  }

  protected alternarMenuCuenta(event: MouseEvent) {
    event.stopPropagation();
    this.menuCuenta.update(abierto => !abierto);
  }

  protected cerrarMenuFuera(event: MouseEvent) {
    if (this.menuCuenta() && !this.host.nativeElement.querySelector('.account')?.contains(event.target as Node)) {
      this.menuCuenta.set(false);
    }
  }

  protected cerrarSesion() {
    this.menuCuenta.set(false);
    this.clienteService.logout();
    void this.router.navigate(['/']);
  }

  private rutaActual() {
    return this.router.url.split(/[?#]/, 1)[0];
  }
}
