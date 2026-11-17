import { ModalDirective } from '../../../shared/directives/modal.directive';
import { mostrarAvisoCliente } from '../cliente-aviso';
import { ClienteNavComponent } from '../components/cliente-nav/cliente-nav.component';
import { ClienteFooterComponent } from '../components/cliente-footer/cliente-footer.component';
import { HorarioService } from '../horario.service';
import { CarritoStorage, ProductoEnCarrito } from '../carrito/carrito.storage';
import { afterNextRender, Component, computed, ElementRef, viewChild, OnInit, ChangeDetectorRef, DestroyRef, inject, signal } from '@angular/core';
import { RouterModule } from '@angular/router';
import { CommonModule } from '@angular/common';
import { AdministracionService } from '../../personal/administracion/administracion.service';

import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CATALOG_CATEGORIES } from './catalogo';
import { AnaliticaService, ProductoAnalitica } from '../../../core/analitica/analitica.service';

interface MenuProduct {
  id: number | null;
  name: string;
  title: string;
  price: number;
  stock: number;
  category: number;
  description: string;
  image: string;
  /** false = agotado hoy (lo marca el administrador). */
  available: boolean;
}

@Component({
  selector: 'app-menu',
  standalone: true,
  imports: [ModalDirective, ClienteNavComponent, ClienteFooterComponent, CommonModule, RouterModule],
  templateUrl: './menu.component.html',
  styleUrls: ['./menu.component.css'],
  host: { '(window:scroll)': 'actualizarBotonSubir()' },
})
export class MenuComponent implements OnInit {
  protected readonly horario = inject(HorarioService);
  heroVideoReady = false;
  heroVideoFailed = false;
  private readonly heroVideo = viewChild<ElementRef<HTMLVideoElement>>('heroVideo');
  private readonly tituloInicio = viewChild<ElementRef<HTMLHeadingElement>>('tituloInicio');
  readonly mostrarBotonSubir = signal(false);
  readonly heroVideoSource = typeof window !== 'undefined' && window.matchMedia('(max-width: 767px)').matches
    ? 'portada/delicias-mitad-y-mitad-movil.mp4'
    : 'portada/delicias-mitad-y-mitad.mp4';
  private readonly autoplayHero = typeof window !== 'undefined'
    && !window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  readonly autoplayPreload = this.autoplayHero ? 'auto' : 'none';

  mostrarModalLogin = false; 
  
  categories = CATALOG_CATEGORIES;
  selectedCategory = 0;
  catalogStatus: 'loading' | 'ready' | 'error' = 'loading';
  products: MenuProduct[] = [];
  /** Tarjetas de carga mientras llega la carta. */
  readonly placeholders = Array.from({ length: 8 }, (_, i) => i);

  get filteredProducts() {
    return this.selectedCategory === 0
      ? this.products
      : this.products.filter(product => product.category === this.selectedCategory);
  }

  get activeCategory() {
    return this.categories.find(category => category.id === this.selectedCategory);
  }

  private readonly carritoStorage = inject(CarritoStorage);
  private readonly analitica = inject(AnaliticaService);
  readonly cartCount = this.carritoStorage.count;
  readonly cartTotal = this.carritoStorage.total;
  readonly cantidades = computed(() => {
    const cantidades = new Map<number, number>();
    for (const item of this.carritoStorage.items()) {
      cantidades.set(item.idProducto, (cantidades.get(item.idProducto) ?? 0) + item.cantidad);
    }
    return cantidades;
  });

  constructor(
    private readonly gerenteService: AdministracionService,
    private readonly cdr: ChangeDetectorRef,
    private readonly destroyRef: DestroyRef
  ) {
    afterNextRender(() => {
      this.actualizarBotonSubir();
      const video = this.heroVideo()?.nativeElement;
      if (!video) return;
      video.muted = true;
      if (this.autoplayHero) {
        void video.play().catch(() => {});
      }
    });
  }

  ngOnInit() {
    this.horario.actualizar();
    this.horario.vigilar();
    this.fetchProductsData();
  }

  fetchProductsData() {
    this.catalogStatus = 'loading';
    // La carta viene de la base de datos: fotos, descripciones, orden y destacados los define el administrador.
    this.gerenteService.obtenerCarta().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: productos => {
        this.products = (productos ?? []).flatMap((product): MenuProduct[] => {
          const id = Number(product.id);
          const price = Number(product.precio);
          const stock = Number(product.stock);
          if (typeof product.nombre !== 'string' || !Number.isInteger(id) || id < 1 || !Number.isFinite(price) || price < 0) return [];
          return [{
            id,
            name: product.nombre,
            title: product.nombre,
            price,
            stock: Number.isFinite(stock) ? stock : 0,
            category: Number(product.categoria?.id),
            description: product.descripcion ?? '',
            image: product.imagenUrl ?? '',
            available: product.disponible !== false,
          }];
        });
        this.catalogStatus = 'ready';
        this.analitica.registrarCategorias(this.products.map(product => ({
          id: product.id,
          categoria: this.categories.find(category => category.id === product.category)?.name,
        })));
        this.medirCarta();
        this.cdr.markForCheck();
      },
      error: () => {
        this.catalogStatus = 'error';
        this.cdr.markForCheck();
      },
    });
  }

  seleccionarCategoria(idCategoria: number) {
    if (this.selectedCategory === idCategoria) return;
    this.selectedCategory = idCategoria;
    this.medirCarta();
  }

  private medirCarta() {
    if (this.catalogStatus !== 'ready') return;
    const disponibles = this.filteredProducts.filter(product => product.id !== null && !this.agotado(product));
    this.analitica.verCarta(this.activeCategory?.name ?? 'Carta completa', disponibles.map(product => this.paraAnalitica(product, 1)));
  }

  private paraAnalitica(product: MenuProduct, cantidad: number): ProductoAnalitica {
    return { idProducto: product.id ?? 0, nombre: product.name, precio: product.price, cantidad };
  }

  /** Sin stock o marcado "Agotado hoy" por el administrador. */
  agotado(product: MenuProduct): boolean {
    return !product.available || product.stock <= 0;
  }

  ocultarImagenNoDisponible(product: MenuProduct) {
    product.image = '';
  }

  agregarAlCarrito(product: MenuProduct) {
    if (this.catalogStatus !== 'ready' || product.id === null || this.agotado(product)) return;
    const carrito = this.carritoStorage.leer<ProductoEnCarrito>();
    const cantidad = carrito.reduce((total, item) => item.idProducto === product.id ? total + item.cantidad : total, 0);
    if (cantidad >= product.stock) return;
    const existente = carrito.find(item => item.idProducto === product.id && !item.detalleExtra?.trim());
    if (existente) {
      existente.cantidad++;
      existente.precio = product.price;
      existente.imagen = product.image;
    } else {
      carrito.push({ idProducto: product.id, nombre: product.name, precio: product.price, imagen: product.image, cantidad: 1 });
    }

    this.carritoStorage.guardar(carrito);
    this.analitica.agregarAlCarrito(this.paraAnalitica(product, 1));
  }

  quitarDelCarrito(product: MenuProduct) {
    const carrito = this.carritoStorage.leer<ProductoEnCarrito>();
    const coincide = (item: ProductoEnCarrito) => item.idProducto === product.id;
    const indiceSinNota = carrito.findIndex(item => coincide(item) && !item.detalleExtra?.trim());
    const indice = indiceSinNota >= 0 ? indiceSinNota : carrito.findIndex(coincide);
    if (indice < 0) return;
    if (carrito[indice].cantidad > 1) carrito[indice].cantidad--;
    else carrito.splice(indice, 1);
    this.carritoStorage.guardar(carrito);
    this.analitica.quitarDelCarrito(this.paraAnalitica(product, 1));
  }

  // --- METODOS MODAL ---
  cerrarModal(boton?: HTMLButtonElement) {
    boton?.classList.add('close-modal-pressed');
    this.mostrarModalLogin = false;
  }

  onLoginExitoso() {
    this.mostrarModalLogin = false;
    this.notify('¡Bienvenido!', 'Sesión iniciada', 'success');
  }

  // --- UI/UX ---
  private notify(title: string, message = '', type: 'success' | 'error' | 'warn' = 'success', timeout = 1800) {
    mostrarAvisoCliente(title, message, type, timeout);
  }

  irAlMenu() {
    const menuElement = document.getElementById('menu-abajo');
    if (menuElement) {
      menuElement.scrollIntoView({ behavior: this.autoplayHero ? 'smooth' : 'auto', block: 'start' });
    }
  }

  actualizarBotonSubir() {
    this.mostrarBotonSubir.set(window.scrollY > 320);
  }

  volverArriba(event: MouseEvent) {
    this.tituloInicio()?.nativeElement.focus({ preventScroll: true });
    const reducirMovimiento = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.scrollTo({ top: 0, behavior: reducirMovimiento || event.detail === 0 ? 'instant' : 'smooth' });
  }
}
