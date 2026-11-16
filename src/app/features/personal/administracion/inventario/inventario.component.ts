import { ChangeDetectorRef, Component, HostListener, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { DatePipe, DecimalPipe } from '@angular/common';
import { firstValueFrom } from 'rxjs';
import { PersonalSidebarComponent } from '../../components/personal-sidebar/personal-sidebar.component';
import {
  AdministracionService, CategoriaProducto, DatosProducto, MotivoStock, MovimientoStock, Producto,
} from '../administracion.service';
import { EmpleadoService } from '../../empleado.service';
import { mostrarAvisoCliente } from '../../../cliente/cliente-aviso';

const STOCK_BAJO = 5;
const LADO_FOTO = 1000;

type FiltroEstado = '' | 'carta' | 'ocultos' | 'agotados' | 'bajo' | 'destacados';
type Confirmacion = { tipo: 'eliminar'; producto: Producto } | { tipo: 'cerrar-sesion' };

interface GrupoCategoria {
  categoria: string;
  productos: Producto[];
}

interface Formulario {
  nombre: string;
  descripcion: string;
  categoriaId: string;
  precio: number | null;
  stock: number | null;
  orden: number | null;
  visible: boolean;
  disponible: boolean;
  destacado: boolean;
}

@Component({
  selector: 'app-inventario',
  standalone: true,
  imports: [FormsModule, DecimalPipe, DatePipe, PersonalSidebarComponent],
  templateUrl: './inventario.component.html',
  styleUrls: ['../../styles/personal-base.css', './inventario.component.css'],
})
export class InventarioComponent implements OnInit {
  readonly stockBajo = STOCK_BAJO;
  readonly maxDescripcion = 300;

  productos: Producto[] = [];
  categorias: CategoriaProducto[] = [];
  cargando = true;
  errorCarga = false;
  fotosHabilitadas = true;
  cambiandoEstado = new Set<string>();

  // Filtros
  busqueda = '';
  filtroCategoria = '';
  filtroEstado: FiltroEstado = '';

  // Panel de producto (nuevo o edición)
  panelAbierto = false;
  editando: Producto | null = null;
  form: Formulario = this.formularioVacio();
  intentoGuardar = false;
  guardando = false;
  errorForm = '';
  fotoArchivo: Blob | null = null;
  fotoVista: string | null = null;
  procesandoFoto = false;

  // Ajuste de stock
  stockDe: Producto | null = null;
  ajuste = { motivo: 'INGRESO' as MotivoStock, cantidad: null as number | null, nota: '' };
  guardandoStock = false;
  errorStock = '';
  movimientos: MovimientoStock[] = [];
  cargandoMovimientos = false;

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
    this.gerenteService.fotosDisponibles().subscribe({
      next: r => { this.fotosHabilitadas = r.disponible; this.cdRef.detectChanges(); },
      error: () => { this.fotosHabilitadas = false; },
    });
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
      error: () => {
        this.cargando = false;
        this.errorCarga = true;
        this.cdRef.detectChanges();
      },
    });
  }

  cargarCategorias(): void {
    this.gerenteService.listarCategorias().subscribe({
      next: (categorias) => { this.categorias = categorias ?? []; this.cdRef.detectChanges(); },
      error: () => { /* el formulario muestra la lista vacía */ },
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
    const ordenados = [...this.productos].sort((a, b) =>
      Number(!!b.destacado) - Number(!!a.destacado) || (a.orden ?? 0) - (b.orden ?? 0) || a.nombre.localeCompare(b.nombre));

    for (const p of ordenados) {
      if (texto && !this.normalizar(`${p.nombre} ${p.descripcion ?? ''}`).includes(texto)) continue;
      if (this.filtroCategoria && String(p.categoria?.id) !== this.filtroCategoria) continue;
      if (!this.cumpleFiltroEstado(p)) continue;
      const categoria = p.categoria?.nombreCategoria || 'Sin categoría';
      if (!grupos.has(categoria)) grupos.set(categoria, []);
      grupos.get(categoria)!.push(p);
    }
    return Array.from(grupos, ([categoria, productos]) => ({ categoria, productos }));
  }

  private cumpleFiltroEstado(p: Producto): boolean {
    switch (this.filtroEstado) {
      case 'carta': return p.visible !== false;
      case 'ocultos': return p.visible === false;
      case 'agotados': return p.disponible === false || p.stock <= 0;
      case 'bajo': return this.esStockBajo(p);
      case 'destacados': return !!p.destacado;
      default: return true;
    }
  }

  get totalFiltrados(): number {
    return this.gruposFiltrados.reduce((suma, g) => suma + g.productos.length, 0);
  }

  get hayFiltros(): boolean {
    return !!(this.busqueda || this.filtroCategoria || this.filtroEstado);
  }

  get totalEnCarta(): number {
    return this.productos.filter(p => p.visible !== false).length;
  }

  get totalNoDisponibles(): number {
    return this.productos.filter(p => p.visible !== false && (p.disponible === false || p.stock <= 0)).length;
  }

  get totalStockBajo(): number {
    return this.productos.filter(p => this.esStockBajo(p)).length;
  }

  get valorInventario(): number {
    return this.productos.reduce((suma, p) => suma + (Number(p.precio) || 0) * Math.max(p.stock, 0), 0);
  }

  esStockBajo(p: Producto): boolean {
    return p.stock > 0 && p.stock < STOCK_BAJO;
  }

  nivelStock(p: Producto): 'agotado' | 'bajo' | 'ok' {
    return p.stock <= 0 ? 'agotado' : this.esStockBajo(p) ? 'bajo' : 'ok';
  }

  limpiarFiltros() {
    this.busqueda = '';
    this.filtroCategoria = '';
    this.filtroEstado = '';
  }

  ocultarFotoRota(evento: Event) {
    (evento.target as HTMLImageElement).style.visibility = 'hidden';
  }

  // ===== Interruptores rápidos =====
  cambiarEstado(p: Producto, campo: 'visible' | 'disponible' | 'destacado') {
    const clave = `${p.id}-${campo}`;
    if (this.cambiandoEstado.has(clave)) return;
    const valor = campo === 'destacado' ? !p.destacado : !(p[campo] !== false);
    this.cambiandoEstado.add(clave);
    const anterior = p[campo];
    p[campo] = valor;
    this.gerenteService.cambiarEstadoProducto(p.id, { [campo]: valor }).subscribe({
      next: () => {
        this.cambiandoEstado.delete(clave);
        const mensajes = {
          visible: valor ? ['Visible en la carta', p.nombre] : ['Oculto de la carta', `${p.nombre} ya no aparece para los clientes.`],
          disponible: valor ? ['Disponible de nuevo', p.nombre] : ['Marcado como agotado', `${p.nombre} se ve en la carta pero no se puede pedir.`],
          destacado: valor ? ['Producto destacado', `${p.nombre} sale primero en la carta.`] : ['Ya no es destacado', p.nombre],
        }[campo];
        mostrarAvisoCliente(mensajes[0], mensajes[1], 'success', 2400);
        this.cdRef.detectChanges();
      },
      error: () => {
        this.cambiandoEstado.delete(clave);
        p[campo] = anterior;
        mostrarAvisoCliente('No se pudo guardar', 'Intenta de nuevo.', 'error', 3000);
        this.cdRef.detectChanges();
      },
    });
  }

  // ===== Panel de producto =====
  abrirNuevo() {
    this.editando = null;
    this.form = this.formularioVacio();
    this.abrirPanel();
  }

  abrirEdicion(p: Producto) {
    this.editando = p;
    this.form = {
      nombre: p.nombre ?? '',
      descripcion: p.descripcion ?? '',
      categoriaId: p.categoria?.id ? String(p.categoria.id) : '',
      precio: Number(p.precio),
      stock: p.stock,
      orden: p.orden ?? 0,
      visible: p.visible !== false,
      disponible: p.disponible !== false,
      destacado: !!p.destacado,
    };
    this.abrirPanel();
    this.fotoVista = p.imagenUrl || null;
  }

  private abrirPanel() {
    this.intentoGuardar = false;
    this.errorForm = '';
    this.fotoArchivo = null;
    this.fotoVista = null;
    this.panelAbierto = true;
    setTimeout(() => document.getElementById('prod-nombre')?.focus());
  }

  cerrarPanel() {
    if (this.guardando) return;
    this.panelAbierto = false;
    if (this.fotoArchivo && this.fotoVista) URL.revokeObjectURL(this.fotoVista);
    this.fotoArchivo = null;
  }

  /** Reduce la foto a 1000 px y la convierte a WebP en el navegador: sube rápido y carga liviana en la carta. */
  async elegirFoto(evento: Event) {
    const input = evento.target as HTMLInputElement;
    const archivo = input.files?.[0];
    input.value = '';
    if (!archivo) return;
    if (!archivo.type.startsWith('image/')) {
      this.errorForm = 'Elige una imagen (JPG, PNG o WebP).';
      return;
    }
    this.procesandoFoto = true;
    this.errorForm = '';
    try {
      const imagen = await createImageBitmap(archivo);
      const escala = Math.min(1, LADO_FOTO / Math.max(imagen.width, imagen.height));
      const lienzo = document.createElement('canvas');
      lienzo.width = Math.round(imagen.width * escala);
      lienzo.height = Math.round(imagen.height * escala);
      lienzo.getContext('2d')!.drawImage(imagen, 0, 0, lienzo.width, lienzo.height);
      const blob = await new Promise<Blob | null>(listo => lienzo.toBlob(listo, 'image/webp', 0.85));
      if (!blob) throw new Error('sin blob');
      if (this.fotoArchivo && this.fotoVista) URL.revokeObjectURL(this.fotoVista);
      this.fotoArchivo = blob;
      this.fotoVista = URL.createObjectURL(blob);
    } catch {
      this.errorForm = 'No se pudo leer la imagen. Prueba con otra foto.';
    } finally {
      this.procesandoFoto = false;
      this.cdRef.detectChanges();
    }
  }

  async guardarProducto() {
    if (this.guardando) return;
    this.intentoGuardar = true;
    this.errorForm = '';

    const nombre = this.form.nombre.trim();
    const precio = Number(this.form.precio);
    const stock = Number(this.form.stock ?? 0);
    if (!nombre || !this.form.categoriaId || this.form.precio === null) {
      this.errorForm = 'Completa el nombre, la categoría y el precio.';
      return;
    }
    if (!Number.isFinite(precio) || precio <= 0) {
      this.errorForm = 'El precio debe ser mayor que 0.';
      return;
    }
    if (!this.editando && (!Number.isInteger(stock) || stock < 0)) {
      this.errorForm = 'El stock inicial debe ser un número entero, sin decimales.';
      return;
    }

    const datos: DatosProducto = {
      nombre,
      precio,
      categoria: { id: Number(this.form.categoriaId) },
      descripcion: this.form.descripcion.trim() || null,
      visible: this.form.visible,
      disponible: this.form.disponible,
      destacado: this.form.destacado,
      orden: Number(this.form.orden) || 0,
      ...(this.editando ? {} : { stock }),
    };

    this.guardando = true;
    try {
      let producto = this.editando
        ? await firstValueFrom(this.gerenteService.guardarDatosProducto(this.editando.id, datos))
        : await firstValueFrom(this.gerenteService.crearProductoCompleto(datos));
      if (this.fotoArchivo) {
        try {
          producto = await firstValueFrom(this.gerenteService.subirFotoProducto(producto.id, this.fotoArchivo, 'foto.webp'));
        } catch (e: any) {
          mostrarAvisoCliente('Producto guardado sin foto', e?.error?.mensaje || 'No se pudo subir la foto. Intenta de nuevo desde Editar.', 'warn', 4500);
        }
      }
      mostrarAvisoCliente(this.editando ? 'Cambios guardados' : 'Producto agregado a la carta', nombre, 'success', 2600);
      this.guardando = false;
      this.cerrarPanel();
      this.cargarInventario();
    } catch (e: any) {
      this.guardando = false;
      this.errorForm = e?.error?.mensaje || 'No se pudo guardar el producto. Intenta de nuevo.';
      this.cdRef.detectChanges();
    }
  }

  // ===== Stock =====
  abrirStock(p: Producto) {
    this.stockDe = p;
    this.ajuste = { motivo: 'INGRESO', cantidad: null, nota: '' };
    this.errorStock = '';
    this.movimientos = [];
    this.cargandoMovimientos = true;
    this.gerenteService.movimientosStock(p.id).subscribe({
      next: m => { this.movimientos = m ?? []; this.cargandoMovimientos = false; this.cdRef.detectChanges(); },
      error: () => { this.cargandoMovimientos = false; this.cdRef.detectChanges(); },
    });
    setTimeout(() => document.getElementById('stock-cantidad')?.focus());
  }

  cerrarStock() {
    if (this.guardandoStock) return;
    this.stockDe = null;
  }

  get stockResultante(): number | null {
    const p = this.stockDe;
    const cantidad = Number(this.ajuste.cantidad);
    if (!p || this.ajuste.cantidad === null || !Number.isInteger(cantidad) || cantidad < 0) return null;
    if (this.ajuste.motivo === 'INGRESO') return p.stock + cantidad;
    if (this.ajuste.motivo === 'MERMA') return p.stock - cantidad;
    return cantidad;
  }

  guardarStock() {
    const p = this.stockDe;
    if (!p || this.guardandoStock) return;
    const cantidad = Number(this.ajuste.cantidad);
    const resultado = this.stockResultante;
    if (this.ajuste.cantidad === null || !Number.isInteger(cantidad) || cantidad < 0 || (cantidad === 0 && this.ajuste.motivo !== 'CONTEO')) {
      this.errorStock = 'Ingresa una cantidad entera mayor que 0.';
      return;
    }
    if (resultado !== null && resultado < 0) {
      this.errorStock = `No puedes restar más de lo que hay (${p.stock}).`;
      return;
    }
    this.guardandoStock = true;
    this.errorStock = '';
    this.gerenteService.ajustarStock(p.id, { motivo: this.ajuste.motivo, cantidad, nota: this.ajuste.nota.trim() }).subscribe({
      next: actualizado => {
        p.stock = actualizado.stock;
        this.guardandoStock = false;
        mostrarAvisoCliente('Stock actualizado', `${p.nombre}: ${actualizado.stock} unidades.`, 'success', 2600);
        this.stockDe = null;
        this.cdRef.detectChanges();
      },
      error: e => {
        this.guardandoStock = false;
        this.errorStock = e?.error?.mensaje || 'No se pudo guardar el ajuste. Intenta de nuevo.';
        this.cdRef.detectChanges();
      },
    });
  }

  etiquetaMotivo(motivo: string): string {
    return ({ INGRESO: 'Ingreso', MERMA: 'Merma', CONTEO: 'Conteo' } as Record<string, string>)[motivo] ?? motivo;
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
    this.gerenteService.eliminarProducto(accion.producto.id).subscribe({
      next: (r) => {
        this.procesando = false;
        this.confirmacion = null;
        if (r?.ocultado) {
          mostrarAvisoCliente('Producto ocultado', 'Ya tiene ventas registradas, así que se ocultó de la carta en lugar de borrarse.', 'warn', 4500);
        } else {
          mostrarAvisoCliente('Producto eliminado', accion.producto.nombre, 'success', 2400);
        }
        this.cargarInventario();
      },
      error: () => {
        this.procesando = false;
        this.confirmacion = null;
        mostrarAvisoCliente('No se pudo eliminar', 'Intenta de nuevo.', 'error', 3200);
        this.cdRef.detectChanges();
      },
    });
  }

  @HostListener('document:keydown.escape')
  alPresionarEscape() {
    if (this.confirmacion) this.cerrarConfirmacion();
    else if (this.stockDe) this.cerrarStock();
    else if (this.panelAbierto) this.cerrarPanel();
  }

  private formularioVacio(): Formulario {
    return {
      nombre: '', descripcion: '', categoriaId: '', precio: null, stock: null, orden: 0,
      visible: true, disponible: true, destacado: false,
    };
  }

  private normalizar(texto: string): string {
    return texto.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
  }
}
