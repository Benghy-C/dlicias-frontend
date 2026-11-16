import { computed, Injectable, signal } from '@angular/core';

export interface ProductoEnCarrito {
  idProducto: number;
  nombre: string;
  precio: number;
  imagen: string;
  cantidad: number;
  detalleExtra?: string;
}

const INVITADO = 'carrito:invitado';

@Injectable({ providedIn: 'root' })
export class CarritoStorage {
  private readonly productos = signal<ProductoEnCarrito[]>(this.leer());
  readonly items = this.productos.asReadonly();
  readonly count = computed(() => this.items().reduce((total, item) => total + item.cantidad, 0));
  readonly total = computed(() => this.items().reduce((total, item) => total + item.precio * item.cantidad, 0));

  leer<T extends { cantidad: number }>(): T[] {
    try {
      const key = this.claveActual();
      this.migrarCarritoAnterior();
      return this.leerClave<T>(key);
    } catch {
      return [];
    }
  }

  sincronizar() {
    this.productos.set(this.leer());
  }

  guardar(items: ProductoEnCarrito[]) {
    localStorage.setItem(this.claveActual(), JSON.stringify(items));
    this.productos.set([...items]);
  }

  vaciar() {
    this.migrarCarritoAnterior();
    localStorage.removeItem(this.claveActual());
    this.productos.set([]);
  }

  migrarCarritoAnterior() {
    const key = this.claveActual();
    const anterior = localStorage.getItem('carrito');
    if (key === INVITADO || anterior === null) return;

    if (localStorage.getItem(key) === null) localStorage.setItem(key, anterior);
    localStorage.removeItem('carrito');
  }

  incorporarInvitado() {
    if (this.claveActual() === INVITADO) return;
    const guardado = this.leer<ProductoEnCarrito>();
    const invitado = this.leerClave<ProductoEnCarrito>(INVITADO);
    for (const producto of invitado) {
      const existente = guardado.find(item => item.idProducto === producto.idProducto
        && (item.detalleExtra ?? '').trim() === (producto.detalleExtra ?? '').trim());
      if (existente) {
        Object.assign(existente, producto, { cantidad: existente.cantidad + producto.cantidad });
      } else {
        guardado.push(producto);
      }
    }
    if (invitado.length) {
      this.guardar(guardado);
      localStorage.removeItem(INVITADO);
    } else {
      this.productos.set(guardado);
    }
  }

  private claveActual(): string {
    if (!localStorage.getItem('token')) return INVITADO;
    try {
      const id = JSON.parse(localStorage.getItem('cliente') ?? 'null')?.id;
      return Number.isSafeInteger(id) && id > 0 ? `carrito:cliente:${id}` : INVITADO;
    } catch {
      return INVITADO;
    }
  }

  private leerClave<T>(key: string): T[] {
    try {
      const items: unknown = JSON.parse(localStorage.getItem(key) ?? '[]');
      if (!Array.isArray(items)) return [];
      return items.flatMap(item => {
        const idProducto = Number(item?.idProducto ?? item?.id);
        const cantidad = Number(item?.cantidad);
        const precio = Number(item?.precio);
        return Number.isSafeInteger(idProducto) && idProducto > 0 && Number.isSafeInteger(cantidad)
          && cantidad > 0 && Number.isFinite(precio) && precio >= 0
          ? [{ ...item, idProducto, cantidad, precio }]
          : [];
      });
    } catch {
      return [];
    }
  }
}
