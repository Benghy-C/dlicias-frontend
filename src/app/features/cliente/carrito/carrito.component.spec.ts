import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { environment } from 'src/environments/environment';
import { CarritoStorage } from './carrito.storage';
import { ClienteService } from '../cliente.service';
import { CarritoComponent } from './carrito.component';

describe('Carrito', () => {
  let component: CarritoComponent;
  let fixture: ComponentFixture<CarritoComponent>;
  let http: HttpTestingController;
  const checkout = {
    setConfiguration: jasmine.createSpy('setConfiguration'),
    createElement: jasmine.createSpy('createElement').and.resolveTo({}),
    createToken: jasmine.createSpy('createToken')
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CarritoComponent],
      providers: [provideZonelessChangeDetection(), provideRouter([]), provideHttpClient(), provideHttpClientTesting()]
    })
    .compileComponents();

    spyOn(TestBed.inject(ClienteService), 'estaLogueado').and.returnValue(true);
    fixture = TestBed.createComponent(CarritoComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    http = TestBed.inject(HttpTestingController);
    if (environment.onlinePaymentsEnabled) {
      http.expectOne(`${environment.apiUrl}/pagos/niubiz/disponibilidad`).flush({ disponible: true });
    }
    component.onlinePaymentsEnabled = true;
    component.mostrarModalPago = true;
    component.direccionSeleccionada = 'Dirección de prueba';
    component.cobertura.set('disponible');
    component.referenciaEntrega = 'Referencia';
    component.carrito = [{ idProducto: 1, cantidad: 1, precio: 10 }];
    spyOn(TestBed.inject(CarritoStorage), 'leer').and.returnValue(component.carrito);
    component.total = 10;
    component.pago = { tipoPago: 2, tipoComprobante: 1 };
    checkout.setConfiguration.calls.reset();
    checkout.createElement.calls.reset();
    checkout.createElement.and.resolveTo({});
    window.payform = checkout;
  });

  afterEach(() => {
    delete window.payform;
    http.verify();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('verifica una dirección guardada con punto aunque el formato anterior omita la referencia', () => {
    const direccion = 'Jirón Región Grau, Comas';
    spyOn(Storage.prototype, 'getItem').and.callFake(clave => {
      if (clave === 'cliente') return JSON.stringify({ id: 1, direccion: 'Otra dirección' });
      if (clave === 'carrito:entrega:1') return JSON.stringify({ direccion, punto: { lat: -11.94, lng: -77.06 } });
      return null;
    });
    component.mostrarModalPago = false;
    component.cargarDireccionesCliente();
    expect(component.direccionSeleccionada).toBe(direccion);
    const consulta = http.expectOne(`${environment.apiUrl}/pedidos/cobertura`);
    expect(consulta.request.body).toEqual({ latitud: -11.94, longitud: -77.06 });
    consulta.flush({ disponible: true });
    expect(component.cobertura()).toBe('disponible');
  });

  it('recupera una dirección escrita, confirma el centro del mapa y habilita el pago después de verificarlo', async () => {
    const direccion = 'Jirón Región Grau, Comas, Perú';
    const punto = { lat: -11.94, lng: -77.06 };
    spyOn(Storage.prototype, 'getItem').and.callFake(clave =>
      clave === 'cliente' ? JSON.stringify({ id: 1, direccion, referencia: 'Portón negro' }) : null
    );
    const guardar = spyOn(Storage.prototype, 'setItem');
    spyOn(component, 'notify');
    spyOn(window, 'fetch').and.callFake(async input => new Response(JSON.stringify(
      String(input).startsWith('/geoapify-local/')
        ? { apiKey: 'local-test', googleMapsKey: 'local-test' }
        : { results: [{ formatted: direccion, lat: punto.lat, lon: punto.lng, result_type: 'street' }] }
    ), { headers: { 'Content-Type': 'application/json' } }));

    class Mapa {
      private centro: typeof punto;
      private zoom: number;
      constructor(_lienzo: HTMLElement, opciones: { center: typeof punto; zoom: number }) {
        this.centro = opciones.center;
        this.zoom = opciones.zoom;
      }
      getCenter() { return { toJSON: () => this.centro }; }
      getZoom() { return this.zoom; }
      setCenter(centro: typeof punto) { this.centro = centro; }
      setZoom(zoom: number) { this.zoom = zoom; this.zoomChanged?.(); }
      private zoomChanged?: () => void;
      addListener(evento: string, listener: () => void) {
        if (evento === 'tilesloaded') queueMicrotask(listener);
        if (evento === 'zoom_changed') this.zoomChanged = listener;
        return { remove: () => undefined };
      }
    }

    const ventana = window as Window & { google?: unknown };
    const googleOriginal = ventana.google;
    ventana.google = { maps: { importLibrary: async () => ({ Map: Mapa }) } };
    try {
      component.mostrarModalPago = false;
      component.cargarDireccionesCliente();
      fixture.detectChanges();
      const carrito = fixture.nativeElement as HTMLElement;
      const accion = carrito.querySelector<HTMLButtonElement>('.primary-btn')!;
      expect(accion.disabled).toBeFalse();
      expect(accion.textContent).toContain('Confirmar entrega');
      accion.click();
      fixture.detectChanges();
      let confirmar: HTMLButtonElement | null = null;
      for (let intento = 0; intento < 20 && !confirmar; intento++) {
        await new Promise<void>(resolve => setTimeout(resolve, 20));
        fixture.detectChanges();
        confirmar = carrito.querySelector<HTMLButtonElement>('.confirm-map-point');
      }
      expect(confirmar).withContext(carrito.querySelector('.address-modal')?.textContent?.trim() ?? '').not.toBeNull();
      confirmar!.click();
      fixture.detectChanges();
      carrito.querySelector<HTMLButtonElement>('.use-address')!.click();

      const consulta = http.expectOne(`${environment.apiUrl}/pedidos/cobertura`);
      expect(consulta.request.body).toEqual({ latitud: punto.lat, longitud: punto.lng });
      expect(guardar).toHaveBeenCalledWith('carrito:entrega:1', JSON.stringify({
        seleccionada: direccion, direcciones: [{ direccion, referencia: 'Portón negro', punto }]
      }));
      consulta.flush({ disponible: true });
      fixture.detectChanges();
      expect(accion.textContent).toContain('Ir a pagar');
      accion.click();
      http.expectOne(`${environment.apiUrl}/tipos/comprobantes`).flush([]);
      expect(component.mostrarModalPago).toBeTrue();
      http.expectNone(`${environment.apiUrl}/pedidos/crear`);
    } finally {
      if (googleOriginal === undefined) delete ventana.google;
      else ventana.google = googleOriginal;
    }
  });

  it('abre el editor desde el botón Editar y vuelve al pago al cerrar', () => {
    fixture.detectChanges();
    fixture.nativeElement.querySelector('.payment-sheet .text-btn').click();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.payment-sheet')).toBeNull();
    expect(fixture.nativeElement.querySelector('.address-modal')).not.toBeNull();
    expect(component.direccionEnEdicion.direccion).toBe('Dirección de prueba');
    expect(component.direccionEnEdicion.referencia).toBe('Referencia');

    fixture.nativeElement.querySelector('.address-modal .icon-btn').click();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.address-modal')).toBeNull();
    expect(fixture.nativeElement.querySelector('.payment-sheet')).not.toBeNull();
    expect(component.pago).toEqual({ tipoPago: 2, tipoComprobante: 1 });
  });

  for (const disponible of [true, false]) {
    it(`solo vuelve al pago si hay cobertura para la dirección actualizada (${disponible})`, () => {
      spyOn(Storage.prototype, 'getItem').and.callFake(clave => clave === 'cliente' ? '{"id":1}' : null);
      const guardar = spyOn(Storage.prototype, 'setItem');
      spyOn(component, 'notify');
      component.editarEntregaDesdePago();
      const entrega = { direccion: 'Dirección actualizada', referencia: 'Portón negro', punto: { lat: -11.94, lng: -77.06 } };
      component.confirmarNuevaDireccion(entrega);

      expect(component.mostrarModalPago).toBeFalse();
      expect(component.cobertura()).toBe('consultando');
      expect(guardar).toHaveBeenCalledWith('carrito:entrega:1', JSON.stringify({
        seleccionada: entrega.direccion, direcciones: [entrega]
      }));
      const consulta = http.expectOne(`${environment.apiUrl}/pedidos/cobertura`);
      expect(consulta.request.body).toEqual({ latitud: entrega.punto.lat, longitud: entrega.punto.lng });
      consulta.flush({ disponible });

      expect(component.direccionSeleccionada).toBe(entrega.direccion);
      expect(component.mostrarModalPago).toBe(disponible);
      expect(component.cobertura()).toBe(disponible ? 'disponible' : 'fuera');
      if (disponible) http.expectOne(`${environment.apiUrl}/tipos/comprobantes`).flush([]);
      http.expectNone(`${environment.apiUrl}/pedidos/crear`);
    });
  }

  it('monta los campos de Niubiz con el monto del servidor y desbloquea el pago', async () => {
    let camposListos!: () => void;
    const camposPendientes = new Promise<void>(resolve => { camposListos = resolve; });
    checkout.createElement.and.resolveTo({ promise: camposPendientes });
    const confirmar = component.confirmarPago();
    await Promise.resolve();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.card-fields')).toBeNull();
    expect(fixture.nativeElement.querySelector('.payment-footer .total-box')).toBeNull();
    http.expectOne(`${environment.apiUrl}/pedidos/crear`).flush({ id: 42 });
    await new Promise(resolve => setTimeout(resolve, 0));
    http.expectOne(`${environment.apiUrl}/pagos/niubiz/iniciar/42`)
      .flush({ sessionKey: 'sandbox', merchantId: 'comercio', purchaseNumber: '42', amount: 12.5 });
    await new Promise(resolve => setTimeout(resolve, 0));
    fixture.detectChanges();
    const campos = fixture.nativeElement.querySelector('.card-fields');
    expect(getComputedStyle(campos).opacity).toBe('0');
    expect(campos.getBoundingClientRect().height).toBeGreaterThan(0);
    expect(campos.parentElement.getBoundingClientRect().height).toBe(0);
    expect(fixture.nativeElement.querySelector('.modal-primary').disabled).toBeTrue();
    camposListos();
    await confirmar;
    await fixture.whenStable();

    expect(checkout.setConfiguration).toHaveBeenCalledWith(jasmine.objectContaining({ amount: '12.50' }));
    expect(checkout.createElement).toHaveBeenCalledTimes(3);
    expect(fixture.nativeElement.querySelectorAll('.hosted-field').length).toBe(3);
    expect(fixture.nativeElement.querySelector('.card-fields')).toBe(campos);
    expect(getComputedStyle(campos).opacity).toBe('1');
    expect(fixture.nativeElement.querySelector('.modal-primary').disabled).toBeFalse();
    expect(component.carrito.length).toBe(1);
  });

  it('desbloquea el modal y permite cambiar el método si Niubiz falla', async () => {
    const confirmar = component.confirmarPago();
    await Promise.resolve();
    http.expectOne(`${environment.apiUrl}/pedidos/crear`).flush({ id: 42 });
    await new Promise(resolve => setTimeout(resolve, 0));
    http.expectOne(`${environment.apiUrl}/pagos/niubiz/iniciar/42`)
      .flush(null, { status: 502, statusText: 'Bad Gateway' });
    await confirmar;
    await fixture.whenStable();

    expect(checkout.createElement).not.toHaveBeenCalled();
    expect(fixture.nativeElement.querySelector('.modal-primary').disabled).toBeFalse();
    expect(fixture.nativeElement.querySelector('[name="payMethod"]').disabled).toBeFalse();
    expect(component.carrito.length).toBe(1);
    expect(fixture.nativeElement.querySelector('.payment-error').textContent).toContain('campos de la tarjeta');
  });
});
