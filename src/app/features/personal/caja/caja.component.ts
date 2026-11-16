import { Component, ChangeDetectorRef, OnInit } from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { CajaService } from './caja.service';
import { Router } from '@angular/router';
import { finalize } from 'rxjs';
import { EmpleadoService } from '../empleado.service';
import { PersonalSidebarComponent } from '../components/personal-sidebar/personal-sidebar.component';
import { mostrarAvisoCliente } from '../../cliente/cliente-aviso';
import { FacturaRucService, rucValido } from '../../../shared/services/factura-ruc.service';

@Component({
  selector: 'app-cajero',
  standalone: true,
  imports: [DatePipe, DecimalPipe, FormsModule, PersonalSidebarComponent],
  templateUrl: './caja.component.html',
  styleUrls: ['../styles/personal-base.css', './caja.component.css']
})
export class CajaComponent implements OnInit {
  
  //VARIABLES de estado
  numeroPedido: number | null = null;
  pedido: any = null;
  metodoPago = 1;
  tipoComprobante = 1;
  // Datos de factura (RUC real del cliente)
  ruc = '';
  razonSocial = '';
  direccionFiscal = '';
  rucVerificado = false;
  razonSocialEditable = false;
  validandoRuc = false;
  rucError = '';
  subtotal = 0;
  igv = 0;
  total = 0;
  buscando = false;
  cobrando = false;
  observaciones = '';
  readonly cajero = sessionStorage.getItem('usuarioLogin') ?? '';
  readonly metodosPago = [
    { id: 1, nombre: 'Efectivo', icono: 'bi-cash' },
    { id: 2, nombre: 'Tarjeta', icono: 'bi-credit-card' },
    { id: 3, nombre: 'Yape', icono: 'bi-phone' },
    { id: 4, nombre: 'Plin', icono: 'bi-phone' },
  ];

  // --- VARIABLES DEL MODAL ---
  mostrarModal = false;
  modalTitulo = '';
  modalMensaje = '';
  modalTipo: 'success' | 'error' | 'confirm' = 'success';
  modalAccion: 'cobrar' | 'cerrarSesion' | null = null;

  
  constructor(
    private readonly cajeroService: CajaService,
    private readonly facturaRuc: FacturaRucService,
    private readonly empleadoService: EmpleadoService,
    private readonly router: Router,
    private readonly cd: ChangeDetectorRef
  ) {}

  // ABRIR MODAL
  mostrarAlerta(tipo: 'success' | 'error' | 'confirm', titulo: string, mensaje: string, accion?: 'cobrar' | 'cerrarSesion') {
    if (tipo !== 'confirm') {
      mostrarAvisoCliente(titulo, mensaje, tipo, tipo === 'error' ? 4200 : 3000);
      return;
    }
    this.modalTipo = tipo;
    this.modalTitulo = titulo;
    this.modalMensaje = mensaje;
    this.modalAccion = accion || null;
    this.mostrarModal = true;
    this.cd.detectChanges();
  }

  // CERRAR MODAL
  cerrarModal() {
    this.mostrarModal = false;
    this.modalAccion = null;
    this.cd.detectChanges();
  }

  // EJECUTAR ACCIÓN DEL MODAL
  ejecutarAccion() {
    if (this.modalAccion === 'cobrar') {
      this.cerrarModal();
      this.imprimir();
    }

    else if (this.modalAccion === 'cerrarSesion') {
      this.empleadoService.logout();
      this.cerrarModal();
      void this.router.navigate(['/personal/iniciar-sesion']);
    }
  }

  ngOnInit(): void {
    // Desde "Pedidos" llega el id interno; se carga ese pedido y se muestra su número del día.
    const idGuardado = sessionStorage.getItem('idPedidoACobrar');
    if (idGuardado) {
      sessionStorage.removeItem('idPedidoACobrar');
      this.buscarPedido(Number(idGuardado));
    }
  }

  buscarPedido(idInterno?: number) {
    if (!idInterno && !this.numeroPedido) {
      this.mostrarAlerta('error', 'Ingresa un número', 'Escribe el número del pedido que vas a cobrar.');
      return;
    }
    if (this.buscando) return;
    this.buscando = true;

    const consulta = idInterno
      ? this.cajeroService.buscarPedido(idInterno)
      : this.cajeroService.buscarPorNumeroDelDia(this.numeroPedido!);
    consulta.pipe(finalize(() => { this.buscando = false; this.cd.detectChanges(); })).subscribe({
      next: (data) => {
        if (data?.numeroDia) this.numeroPedido = data.numeroDia;
        if (data && data.estado && data.estado.id !== 3) {
          this.mostrarAlerta('error', 'Aún no se puede cobrar', `El pedido #${data.codigo ?? this.numeroPedido} está "${data.estado.nombre}". Solo se cobran pedidos listos.`);
          this.pedido = null;
        } else if (data) {
          this.pedido = data;
          this.tipoComprobante = 1;
          this.limpiarFactura();
          this.calcularTotales();
        } else {
          this.mostrarAlerta('error', 'Pedido no encontrado', `No existe el pedido #${this.numeroPedido}.`);
          this.pedido = null;
        }
        this.cd.detectChanges();
      },
      error: (err) => {
        this.mostrarAlerta('error', 'No se encontró el pedido', err?.status === 404
          ? `Hoy no hay un pedido con el número #${String(this.numeroPedido).padStart(3, '0')}.`
          : 'Revisa el número o la conexión con el servidor.');
        this.pedido = null;
        this.cd.detectChanges();
      }
    });
  }

  calcularTotales() {
    const totalConIgv = this.pedido.totalPedido || 0;
    this.total = totalConIgv;
    this.subtotal = +(totalConIgv / 1.18).toFixed(2);
    this.igv = +(totalConIgv - this.subtotal).toFixed(2);
  }

  cambiarTipoComprobante(tipo: number) {
    this.tipoComprobante = Number(tipo);
    if (this.tipoComprobante === 2) {
      // Si el cliente ya dio su RUC al pedir por la web, se usa ese.
      if (!this.ruc && this.pedido?.rucFactura) {
        this.ruc = this.pedido.rucFactura;
        this.razonSocial = this.pedido.razonSocialFactura ?? '';
        this.direccionFiscal = this.pedido.direccionFactura ?? '';
        this.rucVerificado = true;
        this.razonSocialEditable = false;
      }
    }
    this.cd.detectChanges();
  }

  get facturaLista(): boolean {
    return this.rucVerificado && this.razonSocial.trim().length > 2;
  }

  alCambiarRuc(valor: string) {
    this.ruc = (valor ?? '').replace(/\D/g, '').slice(0, 11);
    this.rucVerificado = false;
    this.rucError = '';
    this.razonSocial = '';
    this.direccionFiscal = '';
    this.razonSocialEditable = false;
  }

  validarRuc() {
    if (this.validandoRuc) return;
    if (!rucValido(this.ruc)) {
      this.rucError = 'El RUC no es válido. Revisa los 11 dígitos.';
      return;
    }
    this.validandoRuc = true;
    this.rucError = '';
    this.facturaRuc.consultar(this.ruc).pipe(finalize(() => { this.validandoRuc = false; this.cd.detectChanges(); })).subscribe({
      next: (datos) => {
        this.rucVerificado = true;
        this.razonSocialEditable = !datos.consultaDisponible;
        this.razonSocial = datos.razonSocial ?? '';
        this.direccionFiscal = datos.direccion ?? '';
      },
      error: (e: Error) => {
        this.rucVerificado = false;
        this.rucError = e.message;
      }
    });
  }

  private limpiarFactura() {
    this.ruc = '';
    this.razonSocial = '';
    this.direccionFiscal = '';
    this.rucVerificado = false;
    this.razonSocialEditable = false;
    this.rucError = '';
  }

  ListaPedidos(event: Event) {
    event.preventDefault();
    void this.router.navigate(['/personal/caja/pedidos']);
  }

  Facturar(event: Event) {
    event.preventDefault();
    void this.router.navigate(['/personal/caja']);
  }

  confirmarCobro() {
    if (!this.pedido) return;
    if (+this.tipoComprobante === 2 && !this.facturaLista) {
      this.mostrarAlerta('error', 'Faltan datos de la factura', 'Ingresa y valida el RUC del cliente antes de cobrar.');
      return;
    }
    this.mostrarAlerta('confirm', `¿Cobrar S/ ${this.total.toFixed(2)}?`, 'Se generará el comprobante y el pedido quedará completado.', 'cobrar');
  }

  imprimir() {
    if (this.cobrando) return;
    if (!this.pedido) {
      this.mostrarAlerta('error', 'Impresión Fallida', 'Primero busque un pedido para imprimir.');
      return;
    }

    this.cobrando = true;
    this.cajeroService.imprimirComprobante(
      this.pedido.id,
      this.tipoComprobante,
      this.metodoPago,
      +this.tipoComprobante === 2
        ? { ruc: this.ruc, razonSocial: this.razonSocial.trim(), direccion: this.direccionFiscal.trim() }
        : undefined
    ).subscribe({
      next: (pdfUrl: string) => {
        console.log("PDF URL:", pdfUrl);
        window.open(pdfUrl, "_blank");

        // Despues de imprimir → cambiar a COMPLETADO
        this.cajeroService.cambiarEstadoPedido(this.pedido.id, 5).subscribe({
            next: () => {
              this.cobrando = false;
              this.mostrarAlerta('success', 'Cobro registrado', `Pedido #${this.pedido.codigo ?? this.pedido.id} completado.`);
              this.pedido = null;
              this.numeroPedido = null;
              this.observaciones = '';
              this.tipoComprobante = 1;
              this.limpiarFactura();
              this.cd.detectChanges();
            },
            error: (err) => {
              console.error("Error cambiando estado del pedido:", err);
              this.cobrando = false;
              this.mostrarAlerta('error', 'Comprobante emitido', 'Pero no se pudo marcar el pedido como completado. Avisa al administrador.');
              this.cd.detectChanges();
            }
          });
      },
      error: (err) => {
        console.error("Error al imprimir:", err);
        this.cobrando = false;
        const detalle = err?.status === 400 && typeof err.error === 'string' ? err.error : 'No se generó el comprobante. Intenta de nuevo.';
        this.mostrarAlerta('error', 'No se pudo cobrar', detalle);
        this.cd.detectChanges();
      }
    });
  }

  limpiar() {
    this.tipoComprobante = 1;
    this.limpiarFactura();
    this.observaciones = '';
    this.numeroPedido = null;
    this.pedido = null;
    this.cd.detectChanges();
  }

  CerrarSesion(event: Event) {
    event.preventDefault();
    this.mostrarAlerta(
      'confirm',
      'Confirmar Cierre',
      '¿Estás seguro de que deseas cerrar sesión?',
      'cerrarSesion'
    );
  }

}