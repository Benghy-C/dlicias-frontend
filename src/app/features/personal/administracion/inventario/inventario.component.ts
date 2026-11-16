import { ChangeDetectorRef, Component, HostListener, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { DecimalPipe } from '@angular/common';
import { PersonalSidebarComponent } from '../../components/personal-sidebar/personal-sidebar.component';
import { AdministracionService, CategoriaProducto, Producto } from '../administracion.service';
import { EmpleadoService } from '../../empleado.service';
import { mostrarAvisoCliente } from '../../../cliente/cliente-aviso';

const STOCK_BAJO = 5;

type FiltroStock = '' | 'bajo' | 'agotado';
type Confirmacion = { tipo: 'eliminar'; producto: Producto } | { tipo: 'cerrar-sesion' };

interface GrupoCategoria {
  categoria: string;
  productos: Producto[];
}

@Component({
  selector: 'app-inventario',
  standalone: true,
  imports: [FormsModule, DecimalPipe, PersonalSidebarComponent],
  templateUrl: './inventario.component.html',
  styleUrls: ['../../styles/personal-base.css', './inventario.component.css'],
})
export class InventarioComponent implements OnInit {
  readonly stockBajo = STOCK_BAJO;

  productos: Producto[] = [];
  categorias: CategoriaProducto[] = [];
  cargando = true;
  errorCarga = false;

  // Filtros
  busqueda = '';
  filtroCategoria = '';
  filtroStock: FiltroStock = '';

  // Edición en línea de precio y stock
  editandoId: number | null = null;
  edicion = { precio: 0, stock: 0 };
  guardandoEdicion = false;

  // Nuevo producto
  panelNuevoAbierto = false;
  nuevo = this.productoVacio();
  intentoGuardar = false;
  guardando = false;
  errorNuevo = '';

  // Confirmaciones
  confirmacion: Confirmacion | null = null;
  procesando = false;

  constructor(
    private readonly router: Router,
    private readonly gerenteService: AdministracionService,
    private readonly empleadoService: EmpleadoService,
    private readonly cdRef: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    this.cargarInventario();
    this.cargarCategorias();
  }

  // ===== Datos =====
  cargarInventario(): void {
    this.gerenteService.obtenerProductos().subscribe({
      next: (productos) => {
        this.productos = (productos ?? []).map(p => ({ ...p, id: p.id ?? p.idPro }));
        this.cargando = false;
        this.errorCarga = false;
        this.cdRef.detectChanges();
      },
      error: (err) => {
        console.error('Error al cargar inventario:', err);
        this.cargando = false;
        this.errorCarga = true;
        this.cdRef.detectChanges();
      },
    });
  }

  cargarCategorias(): void {
    this.gerenteService.listarCategorias().subscribe({
      next: (categorias) => {
        this.categorias = categorias ?? [];
        this.cdRef.detectChanges();
      },
      error: (err) => console.error('Error al cargar categorías:', err),
    });
  }

  reintentar() {
    this.cargando = true;
    this.cargarInventario();
  }

  // ===== Vista =====
  get gruposFiltrados(): GrupoCategoria[] {
    const texto = this.normalizar(this.busqueda);
    const grupos = new Map<string, Producto[]>();

    for (const p of this.productos) {
      if (texto && !this.normalizar(p.nombre ?? '').includes(texto)) continue;
      if (this.filtroCategoria && String(p.categoria?.id) !== this.filtroCategoria) continue;
      if (this.filtroStock === 'bajo' && !this.esStockBajo(p)) continue;
      if (this.filtroStock === 'agotado' && p.stock > 0) continue;

      const categoria = p.categoria?.nombreCategoria || 'Sin categoría';
      if (!grupos.has(categoria)) grupos.set(categoria, []);
      grupos.get(categoria)!.push(p);
    }
    return Array.from(grupos, ([categoria, productos]) => ({ categoria, productos }));
  }

  get totalFiltrados(): number {
    return this.gruposFiltrados.reduce((suma, g) => suma + g.productos.length, 0);
  }

  get hayFiltros(): boolean {
    return !!(this.busqueda || this.filtroCategoria || this.filtroStock);
  }

  get totalStockBajo(): number {
    return this.productos.filter(p => this.esStockBajo(p)).length;
  }

  get totalAgotados(): number {
    return this.productos.filter(p => p.stock <= 0).length;
  }

  get valorInventario(): number {
    return this.productos.reduce((suma, p) => suma + (Number(p.precio) || 0) * Math.max(p.stock, 0), 0);
  }

  esStockBajo(p: Producto): boolean {
    return p.stock > 0 && p.stock < STOCK_BAJO;
  }

  limpiarFiltros() {
    this.busqueda = '';
    this.filtroCategoria = '';
    this.filtroStock = '';
  }

  // ===== Edición en línea =====
  editar(p: Producto) {
    this.editandoId = p.id;
    this.edicion = { precio: Number(p.precio), stock: p.stock };
    setTimeout(() => (document.getElementById(`precio-${p.id}`) as HTMLInputElement | null)?.select());
  }

  cancelarEdicion() {
    if (this.guardandoEdicion) return;
    this.editandoId = null;
  }

  guardarEdicion(p: Producto) {
    if (this.guardandoEdicion) return;
    const precio = Number(this.edicion.precio);
    const stock = Number(this.edicion.stock);
    if (!Number.isFinite(precio) || precio <= 0 || !Number.isInteger(stock) || stock < 0) {
      mostrarAvisoCliente('Valores no válidos', 'El precio debe ser mayor que 0 y el stock un número entero.', 'warn', 3000);
      return;
    }

    this.guardandoEdicion = true;
    this.gerenteService.actualizarPro(p.id, { precio, stock }).subscribe({
      next: () => {
        p.precio = precio;
        p.stock = stock;
        this.guardandoEdicion = false;
        this.editandoId = null;
        mostrarAvisoCliente('Producto actualizado', p.nombre, 'success', 2200);
        this.cdRef.detectChanges();
      },
      error: (err) => {
        console.error('Error al actualizar producto:', err);
        this.guardandoEdicion = false;
        mostrarAvisoCliente('No se pudo actualizar', 'Intenta de nuevo.', 'error', 3000);
        this.cdRef.detectChanges();
      },
    });
  }

  // ===== Nuevo producto =====
  abrirPanelNuevo() {
    this.nuevo = this.productoVacio();
    this.intentoGuardar = false;
    this.errorNuevo = '';
    this.panelNuevoAbierto = true;
    setTimeout(() => document.getElementById('nuevo-nombre')?.focus());
  }

  cerrarPanelNuevo() {
    if (this.guardando) return;
    this.panelNuevoAbierto = false;
  }

  registrarProducto() {
    if (this.guardando) return;
    this.intentoGuardar = true;
    this.errorNuevo = '';

    const nombre = this.nuevo.nombre.trim();
    const precio = Number(this.nuevo.precio);
    const stock = Number(this.nuevo.stock);
    if (!nombre || !this.nuevo.categoriaId || this.nuevo.precio === null || this.nuevo.stock === null) {
      this.errorNuevo = 'Completa todos los campos.';
      return;
    }
    if (!Number.isFinite(precio) || precio <= 0) {
      this.errorNuevo = 'El precio debe ser mayor que 0.';
      return;
    }
    if (!Number.isInteger(stock) || stock < 0) {
      this.errorNuevo = 'El stock debe ser un número entero, sin decimales.';
      return;
    }

    this.guardando = true;
    this.gerenteService.registrarProducto({ nombre, precio, stock, categoria: { id: Number(this.nuevo.categoriaId) } }).subscribe({
      next: () => {
        this.guardando = false;
        this.panelNuevoAbierto = false;
        mostrarAvisoCliente('Producto registrado', nombre, 'success', 2600);
        this.cargarInventario();
      },
      error: (err) => {
        console.error('Error al registrar producto:', err);
        this.guardando = false;
        this.errorNuevo = 'No se pudo registrar el producto. Intenta de nuevo.';
        this.cdRef.detectChanges();
      },
    });
  }

  // ===== Confirmaciones =====
  eliminarProducto(producto: Producto) {
    this.confirmacion = { tipo: 'eliminar', producto };
  }

  CerrarSesion(event?: Event) {
    event?.preventDefault();
    this.confirmacion = { tipo: 'cerrar-sesion' };
  }

  cerrarConfirmacion() {
    if (this.procesando) return;
    this.confirmacion = null;
  }

  confirmar() {
    const accion = this.confirmacion;
    if (!accion || this.procesando) return;

    if (accion.tipo === 'cerrar-sesion') {
      this.empleadoService.logout();
      this.confirmacion = null;
      void this.router.navigate(['/personal/iniciar-sesion']);
      return;
    }

    this.procesando = true;
    this.gerenteService.BorrarProducto(accion.producto.id).subscribe({
      next: () => {
        this.procesando = false;
        this.confirmacion = null;
        mostrarAvisoCliente('Producto eliminado', accion.producto.nombre, 'success', 2400);
        this.cargarInventario();
      },
      error: (err) => {
        console.error('Error al eliminar producto:', err);
        this.procesando = false;
        this.confirmacion = null;
        mostrarAvisoCliente('No se pudo eliminar', 'Puede estar incluido en pedidos registrados.', 'error', 3200);
        this.cdRef.detectChanges();
      },
    });
  }

  @HostListener('document:keydown.escape')
  alPresionarEscape() {
    if (this.confirmacion) this.cerrarConfirmacion();
    else if (this.panelNuevoAbierto) this.cerrarPanelNuevo();
    else if (this.editandoId !== null) this.cancelarEdicion();
  }

  private productoVacio() {
    return { nombre: '', categoriaId: '', precio: null as number | null, stock: null as number | null };
  }

  private normalizar(texto: string): string {
    return texto.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
  }
}
