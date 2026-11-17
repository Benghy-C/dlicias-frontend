import { ModalDirective } from '../../../shared/directives/modal.directive';
import { actualizarRutaImagenCatalogo } from '../menu/catalogo';
import { mostrarAvisoCliente } from '../cliente-aviso';
import { ClienteNavComponent } from '../components/cliente-nav/cliente-nav.component';
import { CarritoStorage } from './carrito.storage';
import { environment } from 'src/environments/environment';
import { Component, OnDestroy, OnInit, ChangeDetectorRef, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { CommonModule } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { ClienteService } from '../cliente.service';
import { firstValueFrom, from, Subscription, timeout, TimeoutError } from 'rxjs';
import { cargarPayform, liberarPayform, montarCamposNiubiz } from './integrations/niubiz-payform';
import { DireccionEntrega, DireccionEntregaComponent } from './direccion-entrega/direccion-entrega.component';
import { FacturaRucService, rucValido } from '../../../shared/services/factura-ruc.service';
import { HorarioService } from '../horario.service';
import { AnaliticaService, ProductoAnalitica } from '../../../core/analitica/analitica.service';

const AGREGAR_DIRECCION = 'Añadir nueva dirección...';

function esDireccionObsoleta(direccion: string) {
  return /^jr\.?\s+123123$/i.test(direccion.trim());
}

@Component({
  selector: 'app-carrito',
  standalone: true,
  imports: [ClienteNavComponent, ModalDirective, CommonModule, FormsModule, DireccionEntregaComponent],
  templateUrl: './carrito.component.html',
  styleUrls: ['../styles/cliente-portal.css', './carrito.component.css'],
})
export class CarritoComponent implements OnInit, OnDestroy {

  onlinePaymentsEnabled = false;
  private readonly analitica = inject(AnaliticaService);

  carrito: any[] = [];
  total = 0;
  private readonly etapaPago = signal<'crear' | 'cargar-niubiz' | 'iniciar-niubiz' | 'pagar' | null>(null);
  readonly cobertura = signal<'sin-direccion' | 'sin-punto' | 'consultando' | 'disponible' | 'fuera' | 'error'>('sin-direccion');
  private consultaCobertura?: Subscription;
  readonly totalPagoTarjeta = signal<number | null>(null);
  readonly errorPago = signal('');
  titular = '';
  private formularioTarjeta?: {
    idPedido: number;
    payform: Awaited<ReturnType<typeof cargarPayform>>;
    campos: Awaited<ReturnType<typeof montarCamposNiubiz>>;
    token?: string;
  };
  readonly guardando = computed(() => this.etapaPago() !== null);
  readonly preparandoTarjeta = signal(false);
  readonly mensajeProcesando = computed(() => {
    switch (this.etapaPago()) {
      case 'crear': return 'Preparando tu pedido…';
      case 'pagar': return 'Confirmando pago…';
      default: return '';
    }
  });

  mostrarModalVaciar = false;
  mostrarModalPago = false;

  mostrarModalNuevaDireccion = false; 
  private editandoEntregaDesdePago = false;

  direccionEnEdicion: DireccionEntrega = { direccion: '', referencia: '', punto: null };
  abrirMapaAlEditar = false;
  private readonly puntosEntrega = new Map<string, DireccionEntrega>();

  tiposPago: any[] = [];
  tiposComprobante: any[] = [];

  pago: any = { tipoPago: '', tipoComprobante: '' };

  direccionesGuardadas: string[] = [];
  direccionSeleccionada: string = "";
  referenciaEntrega: string = "";

  private readonly carritoStorage = inject(CarritoStorage);
  private readonly facturaRuc = inject(FacturaRucService);
  protected readonly horario = inject(HorarioService);
  /** Último RUC usado por el cliente, para no escribirlo de nuevo. */
  private facturaFrecuente: { ruc: string; razonSocial: string; direccion: string | null } | null = null;

  get cerrado(): boolean {
    return this.horario.estado()?.aceptaPedidos === false;
  }

  // Factura: RUC real del cliente (se valida antes de pagar).
  ruc = '';
  razonSocial = '';
  direccionFiscal = '';
  rucVerificado = false;
  razonSocialEditable = false;
  validandoRuc = false;
  rucError = '';

  get esFactura(): boolean {
    return Number(this.pago.tipoComprobante) === 2;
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
    this.facturaRuc.consultar(this.ruc).subscribe({
      next: (datos) => {
        this.validandoRuc = false;
        this.rucVerificado = true;
        this.razonSocialEditable = !datos.consultaDisponible;
        this.razonSocial = datos.razonSocial ?? '';
        this.direccionFiscal = datos.direccion ?? '';
        this.cdr.detectChanges();
      },
      error: (e: Error) => {
        this.validandoRuc = false;
        this.rucVerificado = false;
        this.rucError = e.message;
        this.cdr.detectChanges();
      }
    });
  }

  constructor(
    private readonly router: Router,
    private readonly route: ActivatedRoute,
    private readonly http: HttpClient,
    private readonly cdr: ChangeDetectorRef,
    private readonly clienteService: ClienteService
  ) {}

  ngOnInit() {
    this.horario.actualizar(true);
    this.horario.vigilar();
    this.cargarCarrito();
    this.analitica.verCarrito(this.productosAnalitica());
    this.cargarDireccionesCliente();
    this.cargarDatosFrecuentes();
    if (environment.onlinePaymentsEnabled && this.sesionActiva) {
      this.clienteService.disponibilidadNiubiz().subscribe({
        next: ({ disponible }) => {
          this.onlinePaymentsEnabled = disponible;
          this.cdr.markForCheck();
        },
        error: () => { this.onlinePaymentsEnabled = false; }
      });
    }
    if (this.route.snapshot.queryParamMap.get('error') === 'niubiz') {
      this.notify('Pago sin confirmar', 'Puedes revisar tus pedidos antes de volver a pagar.', 'error');
      void this.router.navigate([], { relativeTo: this.route, queryParams: { error: null },
        queryParamsHandling: 'merge', replaceUrl: true });
    }
  }

  get sesionActiva() {
    return this.clienteService.estaLogueado();
  }

  // CARGAR DIRECCIONES DEL CLIENTE
  cargarDireccionesCliente() {
    const cliente = JSON.parse(localStorage.getItem('cliente') || '{}');
    this.puntosEntrega.clear();
    for (const valor of [cliente.direccion, cliente.direccion2]) {
      const direccion = typeof valor === 'string' ? valor.trim() : '';
      if (!direccion || esDireccionObsoleta(direccion) || this.puntosEntrega.has(direccion)) continue;
      const referencia = valor === cliente.direccion && typeof cliente.referencia === 'string'
        ? cliente.referencia.trim() : '';
      this.puntosEntrega.set(direccion, { direccion, referencia, punto: null });
    }
    const guardado = this.leerEntregaLocal();
    for (const entrega of guardado.direcciones) this.puntosEntrega.set(entrega.direccion, entrega);
    this.direccionesGuardadas = [...this.puntosEntrega.keys(), AGREGAR_DIRECCION];
    this.direccionSeleccionada = this.puntosEntrega.has(guardado.seleccionada)
      ? guardado.seleccionada : (this.puntosEntrega.keys().next().value ?? '');
    this.referenciaEntrega = this.puntosEntrega.get(this.direccionSeleccionada)?.referencia ?? '';
    this.verificarCobertura();
  }

  /** Direcciones y RUC de pedidos anteriores (sirven en cualquier dispositivo, no solo en este navegador). */
  private cargarDatosFrecuentes() {
    if (!this.sesionActiva) return;
    const { id } = JSON.parse(localStorage.getItem('cliente') || '{}');
    if (!Number.isSafeInteger(id) || id < 1) return;
    this.http.get<{
      direcciones: { direccion: string; referencia: string | null; latitud: number; longitud: number }[];
      factura: { ruc: string; razonSocial: string; direccion: string | null } | null;
    }>(`${environment.apiUrl}/pedidos/datos-frecuentes/${id}`).subscribe({
      next: datos => {
        this.facturaFrecuente = datos.factura;
        let agregadas = false;
        for (const d of datos.direcciones ?? []) {
          const direccion = d.direccion?.trim();
          if (!direccion || esDireccionObsoleta(direccion)) continue;
          const actual = this.puntosEntrega.get(direccion);
          if (actual?.punto) continue;
          this.puntosEntrega.set(direccion, {
            direccion, referencia: actual?.referencia || d.referencia || '', punto: { lat: d.latitud, lng: d.longitud }
          });
          agregadas = true;
        }
        if (!agregadas) return;
        this.direccionesGuardadas = [...this.puntosEntrega.keys(), AGREGAR_DIRECCION];
        if (!this.direccionSeleccionada) this.direccionSeleccionada = this.puntosEntrega.keys().next().value ?? '';
        this.referenciaEntrega = this.puntosEntrega.get(this.direccionSeleccionada)?.referencia ?? '';
        this.verificarCobertura();
        this.cdr.markForCheck();
      },
      error: () => { /* Opcional: el carrito funciona igual con las direcciones de este navegador. */ },
    });
  }

  private claveEntregaLocal(): string | null {
    if (!this.sesionActiva) return null;
    const { id } = JSON.parse(localStorage.getItem('cliente') || '{}');
    return Number.isSafeInteger(id) && id > 0 ? `carrito:entrega:${id}` : null;
  }

  private leerEntregaLocal(): { seleccionada: string; direcciones: DireccionEntrega[] } {
    const vacio = { seleccionada: '', direcciones: [] };
    try {
      const clave = this.claveEntregaLocal();
      if (!clave) return vacio;
      const persistido = localStorage.getItem(clave);
      const datos = JSON.parse(persistido ?? sessionStorage.getItem(clave) ?? 'null');
      if (!datos) return vacio;
      const entradas: DireccionEntrega[] = Array.isArray(datos.direcciones) ? datos.direcciones : [datos];
      const seleccionada: unknown = datos.seleccionada ?? datos.direccion;
      return {
        seleccionada: typeof seleccionada === 'string' ? seleccionada.trim() : '',
        direcciones: entradas.flatMap(entrega => {
          if (!entrega || typeof entrega.direccion !== 'string' || !entrega.direccion.trim()
            || esDireccionObsoleta(entrega.direccion)) return [];
          const punto = entrega.punto;
          return [{
            direccion: entrega.direccion.trim(),
            referencia: typeof entrega.referencia === 'string' ? entrega.referencia : '',
            punto: punto && Number.isFinite(punto.lat) && Number.isFinite(punto.lng)
              && Math.abs(punto.lat) <= 90 && Math.abs(punto.lng) <= 180 ? punto : null
          }];
        })
      };
    } catch {
      return vacio;
    }
  }

  private guardarEntregaLocal() {
    try {
      const clave = this.claveEntregaLocal();
      if (clave) localStorage.setItem(clave, JSON.stringify({
        seleccionada: this.direccionSeleccionada,
        direcciones: [...this.puntosEntrega.values()]
      }));
    } catch {
      // El carrito puede conservar la dirección en memoria si el navegador bloquea el almacenamiento.
    }
  }

  seleccionarDireccion(selector: HTMLSelectElement) {
    if (selector.value === AGREGAR_DIRECCION) {
      selector.value = this.direccionSeleccionada;
      this.agregarNuevaDireccion();
      return;
    }

    this.direccionSeleccionada = selector.value;
    this.referenciaEntrega = this.puntosEntrega.get(selector.value)?.referencia ?? '';
    this.guardarEntregaLocal();
    this.verificarCobertura();
  }

  agregarNuevaDireccion() {
    this.abrirMapaAlEditar = false;
    this.direccionEnEdicion = { direccion: '', referencia: '', punto: null };
    this.mostrarModalNuevaDireccion = true;
  }

  get puntoEntrega() {
    return this.puntosEntrega.get(this.direccionSeleccionada)?.punto ?? null;
  }

  editarDireccionEntrega() {
    this.abrirMapaAlEditar = Boolean(this.direccionSeleccionada && !this.puntoEntrega);
    this.direccionEnEdicion = {
      direccion: this.direccionSeleccionada, referencia: this.referenciaEntrega, punto: this.puntoEntrega
    };
    this.mostrarModalNuevaDireccion = true;
  }

  cambiarReferenciaEntrega(referencia: string) {
    this.referenciaEntrega = referencia;
    if (this.direccionSeleccionada) {
      const entrega = {
        direccion: this.direccionSeleccionada, referencia, punto: this.puntoEntrega
      };
      this.puntosEntrega.set(entrega.direccion, entrega);
      this.guardarEntregaLocal();
    }
  }

  confirmarNuevaDireccion(entrega: DireccionEntrega) {
    if (esDireccionObsoleta(entrega.direccion)) {
      this.notify('Escribe tu dirección de entrega', 'Incluye la calle, el número y el distrito.', 'warn');
      return;
    }
    this.puntosEntrega.set(entrega.direccion, entrega);
    this.direccionesGuardadas = [...this.puntosEntrega.keys(), AGREGAR_DIRECCION];
    this.direccionSeleccionada = entrega.direccion;
    this.referenciaEntrega = entrega.referencia;
    this.guardarEntregaLocal();
    this.mostrarModalNuevaDireccion = false;
    const volverAlPago = this.editandoEntregaDesdePago;
    this.editandoEntregaDesdePago = false;
    this.verificarCobertura(volverAlPago);
    if (entrega.punto) this.notify('Dirección actualizada', '', 'success');
  }

  cerrarModalNuevaDireccion() {
    this.mostrarModalNuevaDireccion = false;
    if (this.editandoEntregaDesdePago) {
      this.editandoEntregaDesdePago = false;
      this.mostrarModalPago = true;
    }
  }

  // CARRITO

  cargarCarrito() {
    this.carrito = this.carritoStorage.leer()
    .map((p: any) => ({
      ...p,
      imagen: actualizarRutaImagenCatalogo(p.imagen || ''),
      detalleExtra: p.detalleExtra || ''
    }));
    this.calcularTotal();
    this.cdr.detectChanges();
  }

  calcularTotal() {
    this.total = this.carrito.reduce((acc, p) => acc + (p.precio * p.cantidad), 0);
  }

  eliminarProducto(index: number) {
    const [eliminado] = this.carrito.splice(index, 1);
    if (eliminado) this.analitica.quitarDelCarrito(this.productoAnalitica(eliminado));
    this.actualizarStorage();
    this.notify('Producto eliminado', '', 'warn', 1500);
  }

  actualizarStorage() {
    this.carritoStorage.guardar(this.carrito);
    this.calcularTotal();
  }

  aumentarCantidad(index: number) {
    this.carrito[index].cantidad++;
    this.actualizarStorage();
    this.analitica.agregarAlCarrito(this.productoAnalitica(this.carrito[index], 1));
  }

  disminuirCantidad(index: number) {
    if (this.carrito[index].cantidad > 1) {
      this.carrito[index].cantidad--;
      this.actualizarStorage();
      this.analitica.quitarDelCarrito(this.productoAnalitica(this.carrito[index], 1));
    }
  }

  // PAGO

  verificarCobertura(volverAlPago = false) {
    this.consultaCobertura?.unsubscribe();
    const punto = this.puntoEntrega;
    if (!this.sesionActiva || !this.direccionSeleccionada || !punto) {
      this.cobertura.set(this.direccionSeleccionada ? 'sin-punto' : 'sin-direccion');
      return;
    }

    this.cobertura.set('consultando');
    this.consultaCobertura = this.http.post<{ disponible: boolean }>(
      environment.apiUrl + '/pedidos/cobertura', { latitud: punto.lat, longitud: punto.lng }
    ).pipe(timeout(10_000)).subscribe({
      next: respuesta => {
        this.cobertura.set(respuesta?.disponible === true ? 'disponible'
          : respuesta?.disponible === false ? 'fuera' : 'error');
        if (volverAlPago && !this.mostrarModalNuevaDireccion && this.cobertura() === 'disponible') {
          this.realizarPedido();
        }
      },
      error: () => this.cobertura.set('error')
    });
  }

  realizarPedido() {
    if (this.guardando()) return;
    const cliente = JSON.parse(localStorage.getItem('cliente') || '{}');
    if (!this.carrito.length) {
      this.notify('Carrito vacío', 'Agrega productos para continuar.', 'warn', 2200);
      return;
    }

    if (!this.sesionActiva || !cliente.id) {
      void this.router.navigate(['/iniciar-sesion'], { queryParams: { volver: 'carrito' } });
      return;
    }

    if (this.cerrado) {
      const estado = this.horario.estado();
      this.analitica.pedidoFueraDeHorario(estado?.pausado ? 'pausa' : 'cerrado');
      this.notify(estado?.pausado ? 'Pedidos en pausa' : 'Ahora estamos cerrados', estado?.detalle ?? '', 'warn');
      return;
    }
    if (this.cobertura() === 'sin-punto') {
      this.editarDireccionEntrega();
      return;
    }
    if (this.cobertura() !== 'disponible') return;
    if (!this.referenciaEntrega.trim()) {
      this.notify('Completa la entrega', 'Ingresa una referencia de entrega.', 'warn');
      return;
    }
    this.errorPago.set('');
    this.titular = [cliente.nombre, cliente.apellido].filter(Boolean).join(' ');
    this.mostrarModalPago = true;
    this.analitica.iniciarPago(this.productosAnalitica());
    this.cargarTipos();
  }

  cargarTipos() {
    this.http.get(environment.apiUrl + '/tipos/comprobantes').subscribe({
      next: (res: any) => {
        const tipos = Array.isArray(res) ? res : [];
        this.tiposComprobante = Array.from(
          new Map(
            tipos.map((tipo: any) => [
              String(tipo.nombreTipoComprobante || '').trim().toLowerCase(),
              tipo
            ])
          ).values()
        );
        this.cdr.detectChanges();
      },
      error: (err) => console.error('Error tipos/comprobantes', err)
    });
  }

  // VALIDACIÓN COMPLETA ANTES DE PAGAR

  async confirmarPago() {
    if (this.guardando() || this.cobertura() !== 'disponible') {
      return;
    }

    if (!this.direccionSeleccionada || this.direccionSeleccionada === "Añadir nueva dirección...") {
      this.notify("Falta dirección", "Selecciona o ingresa una dirección.", "warn");
      return;
    }

    if (!this.referenciaEntrega || this.referenciaEntrega.trim() === "") {
      this.notify("Falta referencia", "Ingresa una referencia de entrega.", "warn");
      return;
    }

    if (!this.pago.tipoPago || !this.pago.tipoComprobante) {
      this.notify('Faltan datos', 'Selecciona método de pago y comprobante.', 'warn');
      return;
    }

    if (this.esFactura && (!this.rucVerificado || this.razonSocial.trim().length < 3)) {
      this.notify('Faltan datos de la factura', 'Ingresa y valida tu RUC para recibir la factura.', 'warn');
      return;
    }

    const tipoPagoId = Number(this.pago.tipoPago);

    const enLinea = tipoPagoId === 2;
    if (tipoPagoId !== 1 && (!enLinea || !this.onlinePaymentsEnabled)) {
      return;
    }

    this.errorPago.set('');
    if (!this.formularioTarjeta) this.analitica.elegirMetodoPago(enLinea ? 'tarjeta' : 'efectivo', this.productosAnalitica());
    if (enLinea && this.formularioTarjeta) {
      await this.pagarConTarjeta();
      return;
    }

    this.preparandoTarjeta.set(enLinea);
    this.etapaPago.set(enLinea ? 'cargar-niubiz' : 'crear');
    try {
      const payform = enLinea ? await cargarPayform() : undefined;
      this.etapaPago.set('crear');
      const idPedido = await this.crearPedido(enLinea);
      if (payform) {
        this.etapaPago.set('iniciar-niubiz');
        const sesion = await firstValueFrom(this.clienteService.iniciarPagoNiubiz(idPedido).pipe(timeout(45_000)));
        this.totalPagoTarjeta.set(sesion.amount);
        this.cdr.detectChanges();
        const campos = await firstValueFrom(from(montarCamposNiubiz(payform, sesion)).pipe(timeout(15_000)));
        this.formularioTarjeta = { idPedido, payform, campos };
      } else {
        this.analitica.compra(idPedido, 'efectivo', this.productosAnalitica());
        this.finalizarFlow('success', '¡Pedido Recibido!', 'Tu orden ha sido enviada a cocina (Pago Efectivo).');
      }
    } catch (error) {
      const etapa = this.etapaPago();
      if (etapa === 'crear') {
        const respuesta = error as { status?: number; error?: { cobertura?: string; horario?: string } } | null;
        if (respuesta?.status === 409 && respuesta.error?.horario) {
          this.analitica.pedidoFueraDeHorario('cerrado');
          this.mostrarModalPago = false;
          this.horario.actualizar(true);
          this.notify('No podemos recibir tu pedido ahora', respuesta.error.horario, 'warn');
        } else if (respuesta?.status === 422 || respuesta?.error?.cobertura) {
          this.cobertura.set(respuesta.status === 422 ? 'fuera' : this.puntoEntrega ? 'error' : 'sin-punto');
          this.mostrarModalPago = false;
        } else if (enLinea && respuesta?.status === 503) {
          this.onlinePaymentsEnabled = false;
          this.pago.tipoPago = 1;
          this.notify('Pago en línea no disponible', 'Puedes pagar en efectivo al recibir tu pedido.', 'error');
        } else {
          const detalle = error instanceof TimeoutError
            ? 'El servidor tardó en responder. Tu carrito sigue disponible.'
            : 'Revisa tu carrito e intenta de nuevo.';
          this.notify('No se pudo preparar el pedido', detalle, 'error');
        }
      } else {
        this.reiniciarFormulario();
        this.errorPago.set('No pudimos cargar los campos de la tarjeta. Intenta de nuevo o elige efectivo.');
      }
    } finally {
      this.preparandoTarjeta.set(false);
      this.etapaPago.set(null);
    }
  }

  private async pagarConTarjeta() {
    const formulario = this.formularioTarjeta!;
    const cliente = JSON.parse(localStorage.getItem('cliente') || '{}');
    const name = this.titular.normalize('NFD').replace(/\p{M}/gu, '').replace(/[^a-zA-Z ]/g, '').trim();
    if (!name || !cliente.correo) {
      this.errorPago.set('Ingresa el nombre del titular y verifica el correo de tu cuenta.');
      return;
    }

    this.etapaPago.set('pagar');
    try {
      if (!formulario.token) {
        const [nombre, ...apellidos] = name.split(/\s+/);
        const resultado = await firstValueFrom(from(formulario.payform.createToken(formulario.campos, {
          name: nombre, lastName: apellidos.join(' '), email: cliente.correo, alias: 'Compra Dlicias'
        })).pipe(timeout(90_000)));
        if (!resultado?.transactionToken) throw new Error('Niubiz no devolvió un token');
        formulario.token = resultado.transactionToken;
      }
      await firstValueFrom(this.clienteService.confirmarPagoNiubiz({
        idPedido: formulario.idPedido, transactionToken: formulario.token
      }).pipe(timeout(50_000)));
      this.reiniciarFormulario();
      this.analitica.compra(formulario.idPedido, 'tarjeta', this.productosAnalitica());
      this.finalizarFlow('success', 'Pago confirmado', 'Tu pedido fue enviado a cocina.');
    } catch (error) {
      this.errorPago.set(formulario.token
        ? 'No pudimos confirmar el pago. El pedido aparecerá en el historial cuando se confirme.'
        : error instanceof TimeoutError
          ? 'Niubiz tardó en responder. Vuelve a cargar los campos antes de intentar otra vez.'
          : 'Revisa los datos de la tarjeta de prueba e inténtalo de nuevo.');
      if (!formulario.token && error instanceof TimeoutError) this.reiniciarFormulario();
    } finally {
      this.etapaPago.set(null);
    }
  }

  cambiarMetodoPago() {
    this.reiniciarFormulario();
    this.errorPago.set('');
    if (this.esFactura && !this.ruc && this.facturaFrecuente) {
      // Reutiliza el RUC de la última factura (el backend lo vuelve a validar al crear el pedido).
      this.ruc = this.facturaFrecuente.ruc;
      this.razonSocial = this.facturaFrecuente.razonSocial ?? '';
      this.direccionFiscal = this.facturaFrecuente.direccion ?? '';
      this.rucVerificado = true;
      this.razonSocialEditable = false;
    }
  }

  private reiniciarFormulario() {
    this.formularioTarjeta = undefined;
    if (this.totalPagoTarjeta() !== null) liberarPayform();
    this.totalPagoTarjeta.set(null);
  }

  ngOnDestroy() {
    this.consultaCobertura?.unsubscribe();
    this.reiniciarFormulario();
  }

  private async crearPedido(enLinea: boolean): Promise<number> {
    const cliente = JSON.parse(localStorage.getItem('cliente') || '{}');

    const compraRequest = {
      idCliente: cliente.id,
      idEmpleado: 1,
      items: this.carrito.map((p: any) => ({
        idProducto: p.idProducto || p.id,
        cantidad: p.cantidad,
        detalleExtra: p.detalleExtra || ''
      })),
      idTipoPago: Number(this.pago.tipoPago),
      idTipoComprobante: Number(this.pago.tipoComprobante),
      direccionEntrega: this.direccionSeleccionada,
      referenciaEntrega: this.referenciaEntrega.trim(),
      latitudEntrega: this.puntoEntrega?.lat ?? null,
      longitudEntrega: this.puntoEntrega?.lng ?? null,
      ...(this.esFactura ? {
        rucFactura: this.ruc,
        razonSocialFactura: this.razonSocial.trim(),
        direccionFactura: this.direccionFiscal.trim()
      } : {})
    };

    const solicitud = this.http.post<{ id: number }>(environment.apiUrl + '/pedidos/crear', compraRequest);
    const pedido = await firstValueFrom(enLinea ? solicitud.pipe(timeout(12_000)) : solicitud);
    if (!Number.isSafeInteger(pedido.id) || pedido.id < 1) {
      throw new Error('El servidor no devolvió un pedido válido');
    }
    return pedido.id;
  }

  // ANALÍTICA
  private productoAnalitica(producto: any, cantidad = Number(producto.cantidad)): ProductoAnalitica {
    return { idProducto: Number(producto.idProducto || producto.id), nombre: String(producto.nombre ?? ''), precio: Number(producto.precio), cantidad };
  }

  private productosAnalitica(): ProductoAnalitica[] {
    return this.carrito.map(producto => this.productoAnalitica(producto));
  }

  // FINAL FLOW
  private finalizarFlow(tipo: 'success' | 'warn' | 'error', titulo: string, mensaje: string) {
    this.notify(titulo, mensaje, tipo, 3000);
    this.mostrarModalPago = false;
    this.carrito = [];
    this.carritoStorage.vaciar();
    void this.router.navigate(['/mis-pedidos']);
  }

  cerrarModalPago() {
    if (this.guardando()) {
      return;
    }

    this.cambiarMetodoPago();
    this.mostrarModalPago = false;
  }

  editarEntregaDesdePago() {
    if (this.guardando()) return;

    this.cerrarModalPago();
    this.editandoEntregaDesdePago = true;
    this.editarDireccionEntrega();
  }
  vaciarCarrito() { this.mostrarModalVaciar = true; }
  cerrarModalVaciar() { this.mostrarModalVaciar = false; }

  confirmarVaciarCarrito() {
    this.mostrarModalVaciar = false;
    this.carrito = [];
    this.carritoStorage.vaciar();
    this.cargarCarrito();
    this.notify('Carrito vaciado', '', 'success', 2000);
  }

  inicio(e: Event){ e.preventDefault(); this.router.navigate(['/menu']); }

  // SISTEMA DE TOASTS

  public notify(title: string, message = '', type: 'success' | 'error' | 'warn' = 'success', timeout = 1800) {
    mostrarAvisoCliente(title, message, type, timeout);
  }

}
