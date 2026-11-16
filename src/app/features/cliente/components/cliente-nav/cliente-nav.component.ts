import { Component, inject, output } from '@angular/core';
import { Router, RouterLink, RouterLinkActive } from '@angular/router';
import { ClienteService } from '../../cliente.service';
import { CarritoStorage } from '../../carrito/carrito.storage';

@Component({
  selector: 'app-cliente-nav',
  imports: [RouterLink, RouterLinkActive],
  templateUrl: './cliente-nav.component.html',
  styleUrl: './cliente-nav.component.css',
  host: { '(window:storage)': 'sincronizarCarrito()' },
})
export class ClienteNavComponent {
  private readonly router = inject(Router);
  private readonly clienteService = inject(ClienteService);
  private readonly carritoStorage = inject(CarritoStorage);
  protected readonly cartCount = this.carritoStorage.count;
  readonly requiereSesion = output<void>();

  constructor() {
    this.sincronizarCarrito();
  }

  protected sincronizarCarrito() {
    this.carritoStorage.sincronizar();
  }

  protected activa(ruta: string) {
    return this.router.url.split(/[?#]/, 1)[0] === ruta;
  }

  protected abrir(event: MouseEvent, ruta: string) {
    if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    if (ruta === '/carrito' || this.clienteService.estaLogueado()) {
      void this.router.navigate([ruta]);
    } else if (this.router.url.split(/[?#]/, 1)[0] === '/') {
      this.requiereSesion.emit();
    } else {
      void this.router.navigate(['/iniciar-sesion']);
    }
  }
}
