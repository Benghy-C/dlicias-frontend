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
  // Datos de boleta: documento del comprador (opcional; SUNAT lo exige desde S/ 700).
  boletaTipoDoc: 'DNI' | 'CE' | 'NINGUNO' = 'NINGUNO';
  boletaDocumento = '';
  boletaNombre = '';
  readonly tiposDocumentoBoleta = [
    { id: 'DNI', texto: 'DNI' },
    { id: 'CE', texto: 'Carné ext.' },
    { id: 'NINGUNO', texto: 'Sin documento' },
  ] as const;
  readonly montoBoletaConDocumento = 700;
  /** Validación del DNI en RENIEC: 'ok' rellena el nombre; 'manual' = sin consulta disponible, se escribe a mano. */
  dniEstado: 'idle' | 'buscando' | 'ok' | 'manual' | 'error' = 'idle';
  dniError = '';
  private dniConsultado = '';
  /** Resultado del último cobro: se muestra hasta que el cajero pase al siguiente pedido. */
  cobroExitoso: {
    codigo: string; comprobante: string; pdf: string; tipo: string; total: number; metodo: string; yaExistia: boolean;
  } | null = null;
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
          this.cobroExitoso = null;
          this.tipoComprobante = 1;
          this.limpiarFactura();
          this.cargarDatosBoleta();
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

  alCambiarRuc(valor: string, campo?: HTMLInputElement) {
    this.ruc = (valor ?? '').replace(/\D/g, '').slice(0, 11);
    if (campo && campo.value !== this.ruc) campo.value = this.ruc;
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

  /** Propone el documento del cliente registrado (los pedidos del salón llegan como "Clientes varios"). */
  private cargarDatosBoleta() {
    const cliente = this.pedido?.cliente;
    const numero = String(cliente?.numeroDocumento ?? '').trim();
    if (cliente && cliente.id !== 1 && numero) {
      this.boletaTipoDoc = cliente.tipoDocumento?.id === 2 ? 'CE' : 'DNI';
      this.boletaDocumento = numero;
      this.boletaNombre = `${cliente.nombre ?? ''} ${cliente.apellido ?? ''}`.trim();
      // El documento del cliente ya se validó en RENIEC al registrarse.
      this.dniEstado = 'ok';
      this.dniConsultado = numero;
      this.dniError = '';
    } else {
      this.reiniciarDni();
      this.boletaTipoDoc = 'NINGUNO';
      this.boletaDocumento = '';
      this.boletaNombre = '';
    }
  }

  cambiarTipoDocBoleta(tipo: 'DNI' | 'CE' | 'NINGUNO') {
    this.boletaTipoDoc = tipo;
    this.boletaDocumento = '';
    this.boletaNombre = '';
    this.reiniciarDni();
  }

  private reiniciarDni() {
    this.dniEstado = 'idle';
    this.dniError = '';
    this.dniConsultado = '';
  }

  /** Con los 8 dígitos se consulta RENIEC (igual que en el registro) y se rellena el nombre. */
  private consultarDni() {
    const dni = this.boletaDocumento;
    if (this.boletaTipoDoc !== 'DNI' || !/^\d{8}$/.test(dni) || dni === this.dniConsultado) return;
    this.dniConsultado = dni;
    this.dniEstado = 'buscando';
    this.dniError = '';
    this.cajeroService.consultarDni(dni).subscribe({
      next: (r) => {
        if (this.boletaDocumento !== dni) return; // el cajero ya cambió el número
        if (r.consultaDisponible && r.nombre) {
          this.boletaNombre = r.nombre;
          this.dniEstado = 'ok';
        } else {
          this.dniEstado = 'manual';
        }
        this.cd.detectChanges();
      },
      error: (err) => {
        if (this.boletaDocumento !== dni) return;
        this.dniEstado = 'error';
        this.dniError = err?.error?.mensaje || 'No se pudo validar el DNI. Revisa el número.';
        this.boletaNombre = '';
        this.cd.detectChanges();
      },
    });
  }

  alCambiarDocumentoBoleta(valor: string, campo?: HTMLInputElement) {
    const limpio = (valor ?? '').toUpperCase();
    this.boletaDocumento = this.boletaTipoDoc === 'DNI'
      ? limpio.replace(/\D/g, '').slice(0, 8)
      : limpio.replace(/[^A-Z0-9]/g, '').slice(0, 12);
    // Si el valor limpio no cambió (se escribió una letra), Angular no repinta el campo: se corrige a mano.
    if (campo && campo.value !== this.boletaDocumento) campo.value = this.boletaDocumento;
    if (this.boletaTipoDoc === 'DNI') {
      if (this.boletaDocumento !== this.dniConsultado) {
        if (this.dniEstado === 'ok' || this.dniEstado === 'error') this.boletaNombre = '';
        this.dniEstado = 'idle';
        this.dniError = '';
        this.dniConsultado = this.boletaDocumento.length === 8 ? '' : this.dniConsultado;
      }
      this.consultarDni();
    }
  }

  /** Mensaje de error de los datos de la boleta, o '' si están bien. */
  get errorBoleta(): string {
    if (+this.tipoComprobante !== 1) return '';
    if (this.boletaTipoDoc === 'NINGUNO') {
      return this.total >= this.montoBoletaConDocumento
        ? 'Para boletas de S/ 700 o más, SUNAT exige el DNI o carné de extranjería del cliente.'
        : '';
    }
    if (this.boletaTipoDoc === 'DNI' && !/^\d{8}$/.test(this.boletaDocumento)) return 'El DNI debe tener 8 dígitos.';
    if (this.boletaTipoDoc === 'DNI' && this.dniEstado === 'buscando') return 'Validando el DNI en RENIEC…';
    if (this.boletaTipoDoc === 'DNI' && this.dniEstado === 'error') return this.dniError;
    if (this.boletaTipoDoc === 'CE' && !/^[A-Z0-9]{8,12}$/.test(this.boletaDocumento)) return 'El carné de extranjería debe tener entre 8 y 12 caracteres.';
    if (this.boletaNombre.trim().length < 3) return 'Escribe el nombre del cliente.';
    return '';
  }

  cobrarOtro() {
    this.cobroExitoso = null;
    this.cd.detectChanges();
    setTimeout(() => document.getElementById('cj-numero')?.focus());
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
    if (this.errorBoleta) {
      this.mostrarAlerta('error', 'Revisa los datos de la boleta', this.errorBoleta);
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
    const pedido = this.pedido;
    const esFactura = +this.tipoComprobante === 2;
    this.cajeroService.imprimirComprobante(
      pedido.id,
      this.tipoComprobante,
      this.metodoPago,
      esFactura
        ? { ruc: this.ruc, razonSocial: this.razonSocial.trim(), direccion: this.direccionFiscal.trim() }
        : undefined,
      !esFactura && this.boletaTipoDoc !== 'NINGUNO'
        ? { tipoDocumento: this.boletaTipoDoc, documento: this.boletaDocumento, nombre: this.boletaNombre.trim() }
        : undefined
    ).subscribe({
      next: (emitido) => {
        const resultado = {
          codigo: pedido.codigo ?? String(pedido.id),
          comprobante: emitido.comprobante,
          pdf: emitido.pdf,
          // Si el pedido ya tenía comprobante (por ejemplo, pagado en la web), se muestra ese y no se emite otro.
          yaExistia: emitido.yaExistia === 'true',
          tipo: emitido.comprobante?.startsWith('F') ? 'Factura' : 'Boleta',
          total: this.total,
          metodo: this.metodosPago.find(m => m.id === +this.metodoPago)?.nombre ?? '',
        };
        // El comprobante ya está emitido: ahora se marca el pedido como completado.
        this.cajeroService.cambiarEstadoPedido(pedido.id, 5).subscribe({
          next: () => {
            this.cobrando = false;
            this.cobroExitoso = resultado;
            this.pedido = null;
            this.numeroPedido = null;
            this.observaciones = '';
            this.tipoComprobante = 1;
            this.limpiarFactura();
            this.cd.detectChanges();
          },
          error: (err) => {
            console.error('Error cambiando estado del pedido:', err);
            this.cobrando = false;
            this.cobroExitoso = resultado;
            this.pedido = null;
            this.mostrarAlerta('error', 'Comprobante emitido', 'Pero no se pudo marcar el pedido como completado. Avisa al administrador.');
            this.cd.detectChanges();
          }
        });
      },
      error: (err) => {
        console.error('Error al emitir el comprobante:', err);
        this.cobrando = false;
        const detalle = err?.error?.mensaje
          || (err?.status === 0 ? 'No hay conexión con el servidor.' : 'No se generó el comprobante. Intenta de nuevo.');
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