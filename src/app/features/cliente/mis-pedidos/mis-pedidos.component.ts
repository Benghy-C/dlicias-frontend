import { ModalDirective } from '../../../shared/directives/modal.directive';
import { mostrarAvisoCliente } from '../cliente-aviso';
import { ClienteNavComponent } from '../components/cliente-nav/cliente-nav.component';
import { ClienteFooterComponent } from '../components/cliente-footer/cliente-footer.component';
import { CarritoStorage, ProductoEnCarrito } from '../carrito/carrito.storage';
import { CATALOG_PHOTOS } from '../menu/catalogo';
import { Component, OnInit, OnDestroy, ChangeDetectorRef, inject, computed, signal } from '@angular/core';
import { Router, ActivatedRoute } from '@angular/router';
import { HttpClient } from '@angular/common/http';
import { DatePipe, DecimalPipe } from '@angular/common';
import { ClienteService } from '../cliente.service';
import { Subscription, firstValueFrom } from 'rxjs';
import { environment } from 'src/environments/environment';
import { PedidoRealtimeService } from '../../../core/realtime/pedido-realtime.service';

interface DetalleHistorial {
  cantidad: number;
  subtotal: number;
  detalleExtra?: string | null;
  producto: { id: number; nombre: string };
}

interface PedidoHistorial {
  id: number;
  numeroPedidoCliente: number;
  numeroDia?: number | null;
  codigo?: string;
  fechaPedido: string;
  totalPedido: number;
  estado: { id: number; nombre: string };
  detalles: DetalleHistorial[];
  direccionEntrega?: string | null;
  referenciaEntrega?: string | null;
  metodoPago?: string | null;
  tipoComprobante?: string | null;
  comprobanteNumero?: string | null;
  comprobanteUrl?: string | null;
}

/** Estados del backend: 1 Pendiente, 2 Preparando, 3 Listo, 4 Cancelado, 5 Completado, 6 En camino. */
const ESTADOS: Record<number, { etiqueta: string; icono: string; clase: string; paso: number; mensaje: string }> = {
  1: { etiqueta: 'Recibido', icono: 'bi-receipt', clase: 'recibido', paso: 0, mensaje: 'Recibimos tu pedido. La cocina lo empezará en breve.' },
  2: { etiqueta: 'En preparación', icono: 'bi-fire', clase: 'preparando', paso: 1, mensaje: 'Estamos preparando tu pedido.' },
  3: { etiqueta: 'Listo para salir', icono: 'bi-bag-check', clase: 'listo', paso: 2, mensaje: 'Tu pedido está listo y saldrá en breve.' },
  6: { etiqueta: 'En camino', icono: 'bi-scooter', clase: 'camino', paso: 2, mensaje: 'Tu pedido va en camino. Ten a la mano tu documento.' },
  5: { etiqueta: 'Entregado', icono: 'bi-check2-circle', clase: 'entregado', paso: 3, mensaje: 'Pedido entregado. ¡Buen provecho!' },
  4: { etiqueta: 'Cancelado', icono: 'bi-x-circle', clase: 'cancelado', paso: -1, mensaje: 'Este pedido fue cancelado.' },
};

const PASOS = ['Recibido', 'En preparación', 'En camino', 'Entregado'];

function claveCatalogo(nombre: string): string {
  return nombre.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
}

@Component({
  selector: 'app-historial',
  standalone: true,
  imports: [ClienteNavComponent, ClienteFooterComponent, ModalDirective, DatePipe, DecimalPipe],
  templateUrl: './mis-pedidos.component.html',
  styleUrls: ['../styles/cliente-portal.css', './mis-pedidos.component.css'],
})
export class MisPedidosComponent implements OnInit, OnDestroy {
  private readonly carritoStorage = inject(CarritoStorage);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly http = inject(HttpClient);
  private readonly clienteService = inject(ClienteService);
  private readonly pedidoRealtime = inject(PedidoRealtimeService);
  private readonly cdr = inject(ChangeDetectorRef);

  protected readonly pasos = PASOS;
  protected readonly telefono = '+51987654321';
  protected readonly pedidos = signal<PedidoHistorial[]>([]);
  protected readonly enCurso = computed(() => this.pedidos().filter(p => ![4, 5].includes(p.estado?.id)));
  protected readonly anteriores = computed(() => this.pedidos().filter(p => [4, 5].includes(p.estado?.id)));
  protected readonly pestana = signal<'curso' | 'anteriores'>('curso');
  protected readonly visibles = computed(() => this.pestana() === 'curso' ? this.enCurso() : this.anteriores());

  protected cargando = true;
  protected errorHistorial = false;
  protected repitiendo: number | null = null;
  protected pedidoACancelar: PedidoHistorial | null = null;
  private eligioPestana = false;
  private updateSubscription?: Subscription;

  ngOnInit() {
    if (this.route.snapshot.queryParamMap.get('limpiar') === 'true') {
      // Retorno de un pago exitoso con Niubiz.
      this.carritoStorage.vaciar();
      this.notify('¡Pago procesado!', 'Tu pedido ya está en cocina.', 'success', 5000);
      window.history.replaceState({}, document.title, '/mis-pedidos');
    }

    this.cargarHistorial(true);

    const cliente = this.clienteActual();
    if (cliente?.id) {
      this.updateSubscription = this.pedidoRealtime.escuchar('cliente', cliente.id).subscribe(() => this.cargarHistorial(false));
    }
  }

  ngOnDestroy() {
    this.updateSubscription?.unsubscribe();
  }

  protected estado(pedido: PedidoHistorial) {
    return ESTADOS[pedido.estado?.id] ?? ESTADOS[1];
  }

  protected elegirPestana(pestana: 'curso' | 'anteriores') {
    this.eligioPestana = true;
    this.pestana.set(pestana);
  }

  protected resumenProductos(pedido: PedidoHistorial): string {
    const unidades = pedido.detalles.reduce((total, d) => total + d.cantidad, 0);
    return `${unidades} ${unidades === 1 ? 'producto' : 'productos'}`;
  }

  protected listaCorta(pedido: PedidoHistorial): string {
    return pedido.detalles.map(d => `${d.cantidad}× ${d.producto?.nombre}`).join(', ');
  }

  protected metodoPago(pedido: PedidoHistorial): string {
    const metodo = (pedido.metodoPago ?? '').toLowerCase();
    if (metodo.includes('efectivo')) return 'Efectivo al recibir';
    if (metodo.includes('tarjeta')) return 'Tarjeta';
    return pedido.metodoPago || '—';
  }

  cargarHistorial(mostrarCarga = false) {
    const cliente = this.clienteActual();
    if (!cliente) {
      this.updateSubscription?.unsubscribe();
      void this.router.navigate(['/iniciar-sesion']);
      return;
    }
    if (mostrarCarga) {
      this.cargando = true;
      this.errorHistorial = false;
    }

    this.http.get<PedidoHistorial[]>(`${environment.apiUrl}/pedidos/historial/${cliente.id}`).subscribe({
      next: data => {
        data.sort((a, b) => new Date(b.fechaPedido).getTime() - new Date(a.fechaPedido).getTime());
        this.pedidos.set(data);
        if (!this.eligioPestana) this.pestana.set(this.enCurso().length > 0 ? 'curso' : 'anteriores');
        this.cargando = false;
        this.errorHistorial = false;
        this.cdr.markForCheck();
      },
      error: err => {
        this.cargando = false;
        if (err.status === 403 || err.status === 401) {
          this.clienteService.logout();
          void this.router.navigate(['/iniciar-sesion']);
        } else {
          this.errorHistorial = true;
        }
        this.cdr.markForCheck();
      },
    });
  }

  // --- Cancelar (solo mientras está "Recibido") ---
  protected confirmarCancelacion(pedido: PedidoHistorial) {
    this.pedidoACancelar = pedido;
  }

  protected cerrarModalCancelacion() {
    this.pedidoACancelar = null;
  }

  protected ejecutarCancelacionPedido() {
    const pedido = this.pedidoACancelar;
    if (!pedido) return;
    this.cerrarModalCancelacion();
    this.http.put(`${environment.apiUrl}/pedidos/cancelar/${pedido.id}`, {}).subscribe({
      next: () => {
        this.notify('Pedido cancelado', `El pedido #${pedido.codigo ?? pedido.numeroPedidoCliente} fue cancelado.`, 'success', 2600);
        this.pedidos.update(lista => lista.map(p => p.id === pedido.id ? { ...p, estado: { id: 4, nombre: 'Cancelado' } } : p));
        this.cdr.markForCheck();
      },
      error: () => {
        this.notify('No se pudo cancelar', 'La cocina ya empezó tu pedido. Llámanos si necesitas ayuda.', 'error', 4000);
        this.cargarHistorial(false);
      },
    });
  }

  // --- Volver a pedir: agrega los mismos productos al carrito con los precios actuales ---
  protected async volverAPedir(pedido: PedidoHistorial) {
    if (this.repitiendo !== null) return;
    this.repitiendo = pedido.id;
    try {
      const productos = await firstValueFrom(this.http.get<any[]>(`${environment.apiUrl}/productos/categoriaPro`));
      const porId = new Map(productos.map(p => [Number(p.id ?? p.idPro), p]));
      const fotos = new Map(CATALOG_PHOTOS.map(foto => [claveCatalogo(foto.name), `catalogo/${foto.key}.webp`]));
      const carrito = this.carritoStorage.leer<ProductoEnCarrito>();
      let agregados = 0;
      let faltantes = 0;

      for (const detalle of pedido.detalles) {
        const producto = porId.get(detalle.producto?.id);
        const stock = Number(producto?.stock ?? 0);
        if (!producto || stock <= 0) { faltantes++; continue; }
        const nota = detalle.detalleExtra?.trim() || '';
        const existente = carrito.find(item => item.idProducto === detalle.producto.id && (item.detalleExtra?.trim() || '') === nota);
        const cantidad = Math.min(detalle.cantidad, stock - (existente?.cantidad ?? 0));
        if (cantidad <= 0) { faltantes++; continue; }
        if (existente) {
          existente.cantidad += cantidad;
          existente.precio = Number(producto.precio);
        } else {
          carrito.push({
            idProducto: detalle.producto.id,
            nombre: producto.nombre,
            precio: Number(producto.precio),
            imagen: fotos.get(claveCatalogo(producto.nombre)) ?? '',
            cantidad,
            ...(nota ? { detalleExtra: nota } : {}),
          });
        }
        agregados++;
      }

      if (agregados === 0) {
        this.notify('Sin stock', 'Los productos de este pedido no están disponibles ahora.', 'warn', 3500);
        return;
      }
      this.carritoStorage.guardar(carrito);
      this.notify('Agregado al carrito', faltantes > 0
        ? 'Algunos productos no están disponibles y no se agregaron.'
        : 'Revisa tu carrito y confirma el pedido.', faltantes > 0 ? 'warn' : 'success', 3200);
      void this.router.navigate(['/carrito']);
    } catch {
      this.notify('No se pudo agregar', 'Intenta de nuevo en un momento.', 'error', 3000);
    } finally {
      this.repitiendo = null;
      this.cdr.markForCheck();
    }
  }

  protected irALaCarta() {
    void this.router.navigate(['/']);
  }

  private clienteActual(): { id: number } | null {
    try {
      const cliente = JSON.parse(localStorage.getItem('cliente') || 'null');
      return cliente?.id ? cliente : null;
    } catch {
      return null;
    }
  }

  private notify(title: string, message = '', type: 'success' | 'error' | 'warn' = 'success', timeout = 1800) {
    mostrarAvisoCliente(title, message, type, timeout);
  }
}
