import { Injectable, inject } from '@angular/core';
import { NavigationStart, Router } from '@angular/router';
import { filter } from 'rxjs';
import { environment } from 'src/environments/environment';
import { esRutaPersonal } from '../../features/personal/acceso/personal-access';

/** Producto tal como lo pide GA4 en los eventos de comercio electrónico. */
export interface ProductoAnalitica {
  idProducto: number;
  nombre: string;
  precio: number;
  cantidad: number;
}

type MetodoPago = 'efectivo' | 'tarjeta';

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
  }
}

const MONEDA = 'PEN';
const CLAVE_CATEGORIAS = 'ga:categorias';
const CLAVE_DEPURACION = 'ga:depuracion';

/**
 * Google Analytics 4 para el sitio del cliente.
 * - El ID de medición llega desde la variable GA_MEASUREMENT_ID de Vercel; sin ella no se mide nada.
 * - El módulo del personal (/personal) nunca se mide: la etiqueta no se carga allí y se pausa al entrar.
 * - Las vistas de página las registra GA4 con la medición mejorada (historial del navegador).
 * - Con ?ga_debug=1 en la URL se activa el modo de depuración para DebugView.
 */
@Injectable({ providedIn: 'root' })
export class AnaliticaService {
  private readonly router = inject(Router);
  private readonly idMedicion = environment.gaMeasurementId;
  private cargado = false;
  private categorias = this.leerCategorias();

  iniciar(): void {
    if (!this.idMedicion || typeof window === 'undefined') return;
    this.recordarDepuracion();

    if (!esRutaPersonal(this.router, window.location.pathname)) this.cargar();

    this.router.events.pipe(filter((evento): evento is NavigationStart => evento instanceof NavigationStart))
      .subscribe(evento => {
        const personal = esRutaPersonal(this.router, evento.url);
        this.pausar(personal);
        if (!personal) this.cargar();
      });
  }

  // ---------- Carta y carrito ----------

  /** Guarda la categoría de cada producto para enviarla también desde el carrito. */
  registrarCategorias(productos: { id: number | null; categoria: string | undefined }[]): void {
    for (const producto of productos) {
      if (producto.id !== null && producto.categoria) this.categorias[producto.id] = producto.categoria;
    }
    try { sessionStorage.setItem(CLAVE_CATEGORIAS, JSON.stringify(this.categorias)); } catch { /* sin almacenamiento */ }
  }

  verCarta(nombreLista: string, productos: ProductoAnalitica[]): void {
    this.enviar('view_item_list', {
      item_list_id: this.idLista(nombreLista),
      item_list_name: nombreLista,
      items: productos.map((producto, indice) => ({ ...this.item(producto), index: indice })),
    });
  }

  agregarAlCarrito(producto: ProductoAnalitica): void {
    this.enviar('add_to_cart', this.comercio([producto]));
  }

  quitarDelCarrito(producto: ProductoAnalitica): void {
    this.enviar('remove_from_cart', this.comercio([producto]));
  }

  verCarrito(productos: ProductoAnalitica[]): void {
    if (productos.length) this.enviar('view_cart', this.comercio(productos));
  }

  // ---------- Compra ----------

  iniciarPago(productos: ProductoAnalitica[]): void {
    this.enviar('begin_checkout', this.comercio(productos));
  }

  elegirMetodoPago(metodo: MetodoPago, productos: ProductoAnalitica[]): void {
    this.enviar('add_payment_info', { ...this.comercio(productos), payment_type: metodo });
  }

  /** idPedido es el código interno del pedido: el número del día se reinicia y GA4 descarta compras repetidas. */
  compra(idPedido: number, metodo: MetodoPago, productos: ProductoAnalitica[]): void {
    this.enviar('purchase', {
      ...this.comercio(productos),
      transaction_id: String(idPedido),
      payment_type: metodo,
      shipping: 0,
    });
  }

  pedidoFueraDeHorario(motivo: 'cerrado' | 'pausa'): void {
    this.enviar('pedido_fuera_horario', { motivo });
  }

  // ---------- Cuenta y pedidos ----------

  registro(metodo: string): void {
    this.enviar('sign_up', { method: metodo });
  }

  inicioDeSesion(): void {
    this.enviar('login', { method: 'correo' });
  }

  cancelarPedido(idPedido: number, valor: number): void {
    this.enviar('cancelar_pedido', { transaction_id: String(idPedido), value: this.redondear(valor), currency: MONEDA });
  }

  volverAPedir(idPedido: number): void {
    this.enviar('volver_a_pedir', { transaction_id: String(idPedido) });
  }

  mensajePolloBot(): void {
    this.enviar('chat_pollobot', {});
  }

  // ---------- Internos ----------

  private cargar(): void {
    if (this.cargado || !this.idMedicion) return;
    this.cargado = true;

    window.dataLayer = window.dataLayer || [];
    window.gtag = function gtag() {
      // gtag.js espera el objeto arguments, no un arreglo.
      // eslint-disable-next-line prefer-rest-params
      window.dataLayer!.push(arguments);
    };
    window.gtag('js', new Date());
    window.gtag('config', this.idMedicion, this.depuracion() ? { debug_mode: true } : {});

    const script = document.createElement('script');
    script.async = true;
    script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(this.idMedicion)}`;
    document.head.appendChild(script);
  }

  /** Bandera oficial de Google para detener la etiqueta mientras se usa el módulo del personal. */
  private pausar(pausado: boolean): void {
    (window as unknown as Record<string, boolean>)[`ga-disable-${this.idMedicion}`] = pausado;
  }

  private enviar(evento: string, parametros: Record<string, unknown>): void {
    if (!this.cargado || !window.gtag || esRutaPersonal(this.router, this.router.url)) return;
    window.gtag('event', evento, this.depuracion() ? { ...parametros, debug_mode: true } : parametros);
  }

  private comercio(productos: ProductoAnalitica[]) {
    return {
      currency: MONEDA,
      value: this.redondear(productos.reduce((total, producto) => total + producto.precio * producto.cantidad, 0)),
      items: productos.map(producto => this.item(producto)),
    };
  }

  private item(producto: ProductoAnalitica) {
    const categoria = this.categorias[producto.idProducto];
    return {
      item_id: String(producto.idProducto),
      item_name: producto.nombre,
      ...(categoria ? { item_category: categoria } : {}),
      price: this.redondear(producto.precio),
      quantity: producto.cantidad,
    };
  }

  private idLista(nombre: string): string {
    return nombre.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
  }

  private redondear(valor: number): number {
    return Math.round(valor * 100) / 100;
  }

  private recordarDepuracion(): void {
    try {
      const parametro = new URLSearchParams(window.location.search).get('ga_debug');
      if (parametro === '1') sessionStorage.setItem(CLAVE_DEPURACION, '1');
      if (parametro === '0') sessionStorage.removeItem(CLAVE_DEPURACION);
    } catch { /* sin almacenamiento */ }
  }

  private depuracion(): boolean {
    try { return sessionStorage.getItem(CLAVE_DEPURACION) === '1'; } catch { return false; }
  }

  private leerCategorias(): Record<number, string> {
    try {
      const guardadas: unknown = JSON.parse(sessionStorage.getItem(CLAVE_CATEGORIAS) ?? '{}');
      return guardadas && typeof guardadas === 'object' ? guardadas as Record<number, string> : {};
    } catch {
      return {};
    }
  }
}
