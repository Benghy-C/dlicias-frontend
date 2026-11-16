import { ChangeDetectorRef, Component, OnInit, OnDestroy } from '@angular/core'; 
import { Router } from '@angular/router';
import { SalonService } from '../salon.service';
import { DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Subscription } from 'rxjs'; 
import { EmpleadoService } from '../../empleado.service';
import { PersonalSidebarComponent } from '../../components/personal-sidebar/personal-sidebar.component';
import { mostrarAvisoCliente } from '../../../cliente/cliente-aviso';


@Component({
  selector: 'app-registrar-pedido',
  standalone: true,
  imports: [DecimalPipe, FormsModule, PersonalSidebarComponent],
  templateUrl: './registrar-pedido.component.html',
  styleUrls: ['../../styles/personal-base.css', './registrar-pedido.component.css'],
})
export class RegistrarPedidoComponent implements OnInit, OnDestroy {
  
  // Categorias y Productos
  categorias: any[] = [];
  productos: any[] = [];
  categoriaSeleccionada: number | null = null;
  cargandoProductos = false;
  
  // Pedido Temporal
  pedidoTemporal: any[] = [];
  detallePedido: string = "";
  
  enviando = false;

  //modales 
  mostrarModal = false;
  modalTitulo = '';
  modalMensaje = '';
  modalTipo: 'success' | 'error' | 'confirm' = 'success';
  modalAccion: 'cerrarSesion' | null = null;

  // Suscripcion
  private notificacionSub: Subscription | undefined;

  constructor(
    private readonly router : Router,
    private readonly meseroService : SalonService,
    private readonly empleadoService: EmpleadoService,
    private readonly cdr: ChangeDetectorRef
    
  ) {}

  ngOnInit() {
    this.cargarCategorias();

    // --- ESCUCHAR NOTIFICACIONES ---
    this.notificacionSub = this.meseroService.notificacion$.subscribe((noti: any) => {
        mostrarAvisoCliente('Pedido listo', noti.mensaje, 'success', 5000);
    });
  }

  ngOnDestroy() {
    if (this.notificacionSub) {
        this.notificacionSub.unsubscribe();
    }
  }

  mostrarNotificacion(noti: any) {
    mostrarAvisoCliente(noti.titulo ?? 'Aviso', noti.mensaje, noti.tipo ?? 'warn', 3500);
  }

  cargarCategorias(): void {
    this.meseroService.listarCategorias().subscribe({
      next: (data: any) => { 
        this.categorias = this.obtenerUnicos(data, (item) => item.nombreCategoria);
        if (!this.categoriaSeleccionada && this.categorias.length) this.cargarProductos(this.categorias[0].id);
        this.cdr.detectChanges();
      },
      error: (err: any) => console.error('Error cargando categorías', err)
    });
  }

  cargarProductos(idCategoria: number): void {
    this.categoriaSeleccionada = idCategoria;
    this.cargandoProductos = true;

    this.meseroService.listarProductosPorCategoria(idCategoria).subscribe({
      next: (data: any) => {
        // Los productos ocultos de la carta tampoco se ofrecen en el salón.
        this.productos = this.obtenerUnicos(data.filter((item: any) => item.visible !== false), (item) => item.nombre);
        this.cargandoProductos = false;
        this.cdr.detectChanges();
      },
      error: (err: any) => {
        console.error('Error cargando productos', err);
        this.cargandoProductos = false;
        this.cdr.detectChanges();
      }
    });
  }

  trackByCategoria(index: number, item: any): any {
    return item.id || item.nombreCategoria || index;
  }

  trackByProducto(index: number, item: any): any {
    return item.id || item.nombre || index;
  }

  private obtenerUnicos(items: any[], obtenerClave: (item: any) => string): any[] {
    const unicos = new Map<string, any>();

    (items || []).forEach((item) => {
      const clave = (obtenerClave(item) || '').trim().toLowerCase();
      if (clave && !unicos.has(clave)) {
        unicos.set(clave, item);
      }
    });

    return Array.from(unicos.values());
  }

  agregarAlPedido(producto: any): void {
      const id = producto.id;
      
      if (producto.stock <= 0) {
          this.mostrarNotificacion({ 
              titulo: 'Producto agotado', mensaje: `${producto.nombre} no tiene stock.` 
          });
          return; 
      }

      const itemExistente = this.pedidoTemporal.find(
        p => (p.ID_Producto ?? p.id ?? p.idProducto) === id
      );

      if (itemExistente) {
          if (itemExistente.cantidad < itemExistente.stock) {
              itemExistente.cantidad++;
          } else {
              this.mostrarNotificacion({ 
                  titulo: 'Stock limitado', mensaje: `Ya tienes las ${itemExistente.stock} unidades disponibles de ${itemExistente.nombre}.` 
              });
          }
      } else {
        this.pedidoTemporal.push({ 
            ...producto, 
            cantidad: 1, 
            stock: producto.stock
        });
      }
  }
 
  aumentarCantidad(index: number): void {
      const item = this.pedidoTemporal[index];
      if (item.cantidad < item.stock) {
          item.cantidad++;
      } else {
          this.mostrarNotificacion({ 
              titulo: 'Stock limitado', mensaje: `Solo hay ${item.stock} unidades de ${item.nombre}.` 
          });
      }
  }

  disminuirCantidad(index: number): void {
    if (this.pedidoTemporal[index].cantidad > 1) {
      this.pedidoTemporal[index].cantidad--;
    }
  }

  get totalUnidades(): number {
    return this.pedidoTemporal.reduce((suma, item) => suma + item.cantidad, 0);
  }

  cantidadEnOrden(producto: any): number {
    return this.pedidoTemporal.find(p => (p.ID_Producto ?? p.id ?? p.idProducto) === producto.id)?.cantidad ?? 0;
  }

  calcularTotal(): number {
    return this.pedidoTemporal.reduce((total, item) => {
      return total + (item.precio * item.cantidad);
    }, 0);
  }

  eliminarDelPedido(index: number): void {
    this.pedidoTemporal.splice(index, 1);
  }

  

  enviarPedido(): void {
    if (this.enviando || this.pedidoTemporal.length === 0) return;

    const pedidoData = {
      idCliente: 2,
      idEmpleado: 1,
      detalle: this.detallePedido,
      items: this.pedidoTemporal.map((p: any) => ({
        idProducto: p.id || p.ID_Producto,
        cantidad: p.cantidad,
        detalleExtra: this.detallePedido || ''
      }))
    };

    // La orden se limpia solo cuando el servidor confirma, para no perderla si falla el envío.
    this.enviando = true;
    this.meseroService.crearPedidoMesero(pedidoData).subscribe({
      next: () => {
        this.enviando = false;
        this.pedidoTemporal = [];
        this.detallePedido = '';
        mostrarAvisoCliente('Pedido enviado', 'La cocina ya lo recibió.', 'success', 2800);
        if (this.categoriaSeleccionada) this.cargarProductos(this.categoriaSeleccionada);
        this.cdr.detectChanges();
      },
      error: (err: any) => {
        console.error('Error al enviar el pedido:', err);
        this.enviando = false;
        mostrarAvisoCliente('No se pudo enviar', 'Revisa la conexión e intenta de nuevo.', 'error', 3200);
        this.cdr.detectChanges();
      }
    });
  }

  mostrarAlertaCerrarSesion() {
    this.modalTipo = 'confirm';
    this.modalTitulo = 'Confirmar Cierre';
    this.modalMensaje = '¿Estás seguro de que deseas cerrar sesión?';
    this.modalAccion = 'cerrarSesion';
    this.mostrarModal = true;
  }

  cerrarModal() {
    this.mostrarModal = false;
    this.modalAccion = null;
  }

  ejecutarAccion() {
    if (this.modalAccion === 'cerrarSesion') {
      this.finalizarLogout();
    }
  }

  finalizarLogout() {
    this.empleadoService.logout();
    this.cerrarModal();
    void this.router.navigate(['/personal/iniciar-sesion']);
  }

  CerrarSesion(event: Event) {
    event.preventDefault();
    this.mostrarAlertaCerrarSesion();
  }

  // Navegacion
  RegisPedidoObli(event: Event){event.preventDefault(); this.router.navigate(['/personal/salon/nuevo-pedido'])}
  ListPedidos(event: Event){event.preventDefault(); this.router.navigate(['/personal/salon'])}

}
