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
import { CATALOG_CATEGORIES, CATALOG_PHOTOS, CatalogPhoto } from './catalogo';

interface MenuProduct {
  id: number | null;
  name: string;
  title: string;
  price: number;
  stock: number;
  category: number;
  description: string;
  image: string;
}

function catalogKey(name: string): string {
  return name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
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
    ? 'portada/delicias-mitad-y-mitad-mobile.mp4'
    : 'portada/delicias-mitad-y-mitad.mp4';
  private readonly autoplayHero = typeof window !== 'undefined'
    && !window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  readonly autoplayPreload = this.autoplayHero ? 'auto' : 'none';

  mostrarModalLogin = false; 
  
  categories = CATALOG_CATEGORIES;
  selectedCategory = 0;
  catalogStatus: 'loading' | 'ready' | 'error' = 'loading';
  // La vista previa usa el mismo orden que el catálogo real, así la lista no salta al cargar.
  products: MenuProduct[] = CATALOG_PHOTOS.map(photo => this.previewProduct(photo))
    .sort((first, second) => this.productOrder(first) - this.productOrder(second));

  get filteredProducts() {
    return this.selectedCategory === 0
      ? this.products
      : this.products.filter(product => product.category === this.selectedCategory);
  }

  get activeCategory() {
    return this.categories.find(category => category.id === this.selectedCategory);
  }

  private readonly carritoStorage = inject(CarritoStorage);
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
    this.fetchProductsData();
  }

  fetchProductsData() {
    this.catalogStatus = 'loading';
    this.gerenteService.obtenerProductos().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: productos => {
        const photoIndex = new Map(CATALOG_PHOTOS.map(photo => [catalogKey(photo.name), photo]));
        const inventory = productos.flatMap((product): MenuProduct[] => {
          if (typeof product.nombre !== 'string') return [];
          const id = Number(product.id ?? product.idPro);
          const price = Number(product.precio);
          const stock = Number(product.stock);
          if (!Number.isInteger(id) || id < 1 || !Number.isFinite(price) || price < 0) return [];

          const photo = photoIndex.get(catalogKey(product.nombre));
          return [{
            id,
            name: product.nombre,
            title: photo?.title ?? product.nombre,
            price,
            stock: Number.isFinite(stock) ? stock : 0,
            category: photo?.category ?? Number(product.categoria?.id),
            description: photo?.description ?? '',
            image: photo ? `catalogo/${photo.key}.webp` : '',
          }];
        });
        inventory.sort((first, second) => this.productOrder(first) - this.productOrder(second));
        this.products = inventory;
        this.catalogStatus = 'ready';
        this.cdr.markForCheck();
      },
      error: () => {
        this.catalogStatus = 'error';
        this.cdr.markForCheck();
      },
    });
  }

  private previewProduct(photo: CatalogPhoto): MenuProduct {
    return {
      id: null, name: photo.name, title: photo.title, price: photo.price,
      stock: 0, category: photo.category, description: photo.description,
      image: `catalogo/${photo.key}.webp`,
    };
  }

  private productOrder(product: MenuProduct): number {
    const featured = ['combobroaster', 'hamburguesamonster', 'salchipapaespecial', 'limonadaclasica'];
    const key = catalogKey(product.name);
    const featuredIndex = featured.indexOf(key);
    if (featuredIndex >= 0) return featuredIndex;
    const photoIndex = CATALOG_PHOTOS.findIndex(photo => catalogKey(photo.name) === key);
    return photoIndex < 0 ? Number.MAX_SAFE_INTEGER : featured.length + photoIndex;
  }

  ocultarImagenNoDisponible(product: MenuProduct) {
    product.image = '';
  }

  agregarAlCarrito(product: MenuProduct) {
    if (this.catalogStatus !== 'ready' || product.id === null || product.stock <= 0) return;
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
