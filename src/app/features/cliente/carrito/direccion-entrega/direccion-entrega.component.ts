import {
  afterNextRender, Component, DestroyRef, ElementRef, inject, Injector, input, output, signal, viewChild
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import type { Map } from 'leaflet';
import { buscarDireccionCercana, buscarDirecciones, cargarClavesMapa, Coordenadas, SugerenciaDireccion } from '../integrations/geoapify';
import { cargarMapaGoogle, verificarEdificioGoogle, VistaMapaGoogle } from '../integrations/google-maps';

const COMAS = { lat: -11.944, lng: -77.061 };
const ZOOM_ENTRADA = 18;
const PRECISION_ENTRADA_METROS = 25;
const PRECISION_ZONA_METROS = 500;
const ESPERA_UBICACION_MS = 8000;

function normalizarDireccion(direccion: string) {
  return direccion.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
    .replace(/^(jr|giron)\.?\s+/, 'jiron ')
    .replace(/^av\.?\s+/, 'avenida ')
    .split(',').map(parte => parte.trim().replace(/\s+/g, ' '));
}

export interface DireccionEntrega {
  direccion: string;
  referencia: string;
  punto: Coordenadas | null;
}

@Component({
  selector: 'app-direccion-entrega',
  standalone: true,
  imports: [FormsModule],
  templateUrl: './direccion-entrega.component.html',
  styleUrl: './direccion-entrega.component.css',
})
export class DireccionEntregaComponent {
  readonly inicial = input.required<DireccionEntrega>();
  readonly abrirMapaInicial = input(false);
  readonly guardar = output<DireccionEntrega>();
  readonly punto = signal<Coordenadas | null>(null);
  readonly direccion = signal('');
  readonly referencia = signal('');
  readonly sugerencias = signal<SugerenciaDireccion[]>([]);
  readonly itemActivo = signal(-1);
  readonly aviso = signal('');
  readonly mapaDisponible = signal(false);
  readonly buscadorDisponible = signal(false);
  readonly mapaAbierto = signal(false);
  readonly estadoMapa = signal<'cargando' | 'listo' | 'error'>('cargando');
  readonly zoomEntrada = signal(false);
  readonly ubicando = signal(false);
  readonly avisoUbicacion = signal('');
  readonly resolviendoDireccion = signal(false);
  readonly entradaPorMarcar = signal(false);
  readonly edificioLocalizado = signal(false);

  private readonly lienzoMapa = viewChild.required<ElementRef<HTMLElement>>('lienzoMapa');
  private readonly destroy = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly configuracion = new AbortController();
  private apiKey = '';
  private googleMapsKey = '';
  private consulta?: AbortController;
  private esperaBusqueda?: number;
  private mapa?: Map;
  private mapaGoogle?: VistaMapaGoogle;
  private ubicacionSugerida?: Coordenadas;
  private readonly usarCentroMapa = signal(false);
  private zoomSugerido = ZOOM_ENTRADA;
  private solicitudUbicacion?: AbortController;
  private completarDireccionDelPunto = false;
  private direccionElegidaEnBusqueda = false;

  constructor() {
    this.destroy.onDestroy(() => {
      this.configuracion.abort();
      this.solicitudUbicacion?.abort();
      this.cerrarSugerencias();
      this.mapa?.remove();
    });
    afterNextRender(() => {
      const { direccion, referencia, punto } = this.inicial();
      this.direccion.set(direccion);
      this.referencia.set(referencia);
      this.punto.set(punto);
      void this.configurar();
    });
  }

  private async configurar() {
    try {
      const { apiKey = '', googleMapsKey = '' } = await cargarClavesMapa(this.configuracion.signal);
      if (this.destroy.destroyed) return;
      this.apiKey = apiKey;
      this.googleMapsKey = googleMapsKey;
      this.buscadorDisponible.set(Boolean(apiKey));
      this.mapaDisponible.set(Boolean(googleMapsKey || apiKey));
      if (this.abrirMapaInicial() && this.mapaDisponible()) {
        this.abrirMapa();
        const direccion = this.inicial().direccion.trim();
        if (!this.punto() && direccion && this.direccion().trim() === direccion) {
          this.direccionElegidaEnBusqueda = true;
          this.entradaPorMarcar.set(true);
          if (apiKey) void this.ubicarDireccionGuardada(direccion, apiKey);
        }
      }
    } catch {
      if (!this.destroy.destroyed) this.aviso.set('La búsqueda de direcciones no está disponible.');
    }
  }

  private async ubicarDireccionGuardada(direccion: string, apiKey: string) {
    const solicitud = new AbortController();
    this.solicitudUbicacion = solicitud;
    this.resolviendoDireccion.set(true);
    try {
      const partes = normalizarDireccion(direccion);
      const resultados = await buscarDirecciones(direccion, apiKey, solicitud.signal);
      if (solicitud.signal.aborted) return;
      const coincidencia = resultados.find(resultado => {
        const candidato = normalizarDireccion(resultado.formatted);
        return partes.length > 1 && partes[0] === candidato[0] && partes[1] === candidato[1];
      });
      if (!coincidencia) return;
      const punto = { lat: coincidencia.lat, lng: coincidencia.lng };
      if (coincidencia.puntoVerificado) {
        this.punto.set(punto);
        this.entradaPorMarcar.set(false);
      }
      this.mostrarUbicacion(punto, ZOOM_ENTRADA, false);
    } catch {
      // El mapa sigue disponible para confirmar la entrada manualmente.
    } finally {
      if (!solicitud.signal.aborted) this.resolviendoDireccion.set(false);
    }
  }

  actualizarDireccion(direccion: string) {
    const cambio = direccion.trim() !== this.direccion().trim();
    this.direccion.set(direccion);
    if (!cambio) return;
    this.cancelarUbicacion();
    this.cerrarSugerencias();
    this.aviso.set('');
    if (!this.completarDireccionDelPunto) this.quitarPunto();
    const texto = direccion.trim();
    if (!this.apiKey || texto.length < 3) return;
    this.esperaBusqueda = window.setTimeout(() => void this.buscar(texto), 500);
  }

  private async buscar(texto: string) {
    const consulta = new AbortController();
    this.consulta = consulta;
    this.aviso.set('Buscando direcciones…');
    try {
      const resultados = await buscarDirecciones(texto, this.apiKey, consulta.signal);
      if (consulta.signal.aborted) return;
      this.sugerencias.set(resultados);
      this.aviso.set(resultados.length ? '' : 'Prueba con el nombre de la calle y el distrito.');
    } catch {
      if (!consulta.signal.aborted) this.aviso.set('Las sugerencias no están disponibles por el momento.');
    }
  }

  cerrarSugerencias() {
    window.clearTimeout(this.esperaBusqueda);
    this.consulta?.abort();
    this.sugerencias.set([]);
    this.itemActivo.set(-1);
    if (this.aviso() === 'Buscando direcciones…') this.aviso.set('');
  }

  salirDeBusqueda(evento: FocusEvent) {
    if (!(evento.currentTarget as HTMLElement).contains(evento.relatedTarget as Node | null)) {
      this.cerrarSugerencias();
    }
  }

  navegarSugerencias(evento: KeyboardEvent) {
    const resultados = this.sugerencias();
    if (!resultados.length) return;
    if (evento.key === 'Escape') {
      evento.stopPropagation();
      this.cerrarSugerencias();
    } else if (evento.key === 'ArrowDown' || evento.key === 'ArrowUp') {
      evento.preventDefault();
      const activo = this.itemActivo();
      const siguiente = evento.key === 'ArrowDown'
        ? (activo + 1) % resultados.length
        : (activo <= 0 ? resultados.length - 1 : activo - 1);
      this.itemActivo.set(siguiente);
      document.getElementById('sugerencia-entrega-' + siguiente)?.scrollIntoView({ block: 'nearest' });
    } else if (evento.key === 'Enter') {
      evento.preventDefault();
      this.elegirSugerencia(resultados[Math.max(0, this.itemActivo())]);
    }
  }

  async elegirSugerencia(resultado: SugerenciaDireccion) {
    this.cancelarUbicacion();
    this.cerrarSugerencias();
    const texto = this.direccion().trim();
    const numeroEscrito = texto.split(',')[0].match(/\b\d+[a-z]?\b/gi)?.at(-1);
    const numeroDistinto = Boolean(numeroEscrito && numeroEscrito.toLowerCase() !== resultado.housenumber?.toLowerCase());
    this.direccion.set(numeroDistinto ? texto : resultado.formatted);
    this.aviso.set('');
    this.quitarPunto();
    this.direccionElegidaEnBusqueda = true;
    const punto = { lat: resultado.lat, lng: resultado.lng };
    const puntoVerificado = resultado.puntoVerificado && !numeroDistinto;
    this.entradaPorMarcar.set(!puntoVerificado);
    if (puntoVerificado) this.punto.set(punto);
    const numero = numeroEscrito ?? resultado.housenumber;
    if (puntoVerificado || !this.googleMapsKey || !resultado.street || !numero) {
      this.mostrarUbicacion(punto, ZOOM_ENTRADA, false);
      this.enfocarMapa();
      return;
    }

    const solicitud = new AbortController();
    this.solicitudUbicacion = solicitud;
    this.resolviendoDireccion.set(true);
    let edificio: Coordenadas | null = null;
    try {
      const consulta = [...new Set([`${resultado.street} ${numero}`, resultado.district, resultado.city, 'Perú'])]
        .filter(Boolean).join(', ');
      edificio = await verificarEdificioGoogle(consulta, resultado.street, numero, punto, this.googleMapsKey, solicitud.signal);
    } catch {
      // Si el servicio de verificación falla, se conserva la opción de marcar la entrada.
    }
    if (solicitud.signal.aborted) return;
    this.resolviendoDireccion.set(false);
    this.edificioLocalizado.set(Boolean(edificio));
    this.mostrarUbicacion(edificio ?? punto, ZOOM_ENTRADA, false);
    this.enfocarMapa();
  }

  private cancelarUbicacion() {
    this.solicitudUbicacion?.abort();
    this.solicitudUbicacion = undefined;
    this.ubicando.set(false);
    this.avisoUbicacion.set('');
    this.resolviendoDireccion.set(false);
  }

  usarMiUbicacion() {
    if (!navigator.geolocation) {
      this.avisoUbicacion.set('La ubicación del dispositivo no está disponible.');
      return;
    }
    this.cerrarSugerencias();
    this.aviso.set('');
    this.cancelarUbicacion();
    this.ubicando.set(true);
    const gps = navigator.geolocation;
    const solicitud = new AbortController();
    this.solicitudUbicacion = solicitud;
    const detener = () => window.clearTimeout(timer);
    const terminar = () => {
      if (solicitud.signal.aborted || !this.ubicando()) return false;
      window.clearTimeout(timer);
      solicitud.signal.removeEventListener('abort', detener);
      this.ubicando.set(false);
      return true;
    };
    const informarError = (mensaje = 'No pudimos obtener tu ubicación. Busca tu calle y distrito.') => {
      if (terminar()) this.avisoUbicacion.set(mensaje);
    };
    const timer = window.setTimeout(informarError, ESPERA_UBICACION_MS);
    solicitud.signal.addEventListener('abort', detener, { once: true });
    gps.getCurrentPosition(({ coords }) => {
      if (!Number.isFinite(coords.latitude) || !Number.isFinite(coords.longitude)
        || Math.abs(coords.latitude) > 90 || Math.abs(coords.longitude) > 180
        || !Number.isFinite(coords.accuracy) || coords.accuracy < 0) {
        informarError();
        return;
      }
      if (terminar()) void this.mostrarUbicacionDelDispositivo(coords, solicitud.signal);
    }, error => {
      informarError(error.code === error.PERMISSION_DENIED
        ? 'Permite la ubicación para este sitio en tu navegador.'
        : undefined);
    }, { enableHighAccuracy: true, timeout: ESPERA_UBICACION_MS, maximumAge: 0 });
  }

  private mostrarUbicacionDelDispositivo(coords: GeolocationCoordinates, signal: AbortSignal) {
    if (coords.accuracy > PRECISION_ZONA_METROS) {
      this.avisoUbicacion.set('El dispositivo no pudo ubicarte con suficiente precisión. Busca tu calle y distrito.');
      return;
    }
    const punto = { lat: coords.latitude, lng: coords.longitude };
    this.entradaPorMarcar.set(false);
    this.quitarPunto();
    this.direccion.set('');
    const aproximada = coords.accuracy > PRECISION_ENTRADA_METROS;
    this.mostrarUbicacion(punto, aproximada ? 16 : ZOOM_ENTRADA, !aproximada);
    this.enfocarMapa();
    void this.actualizarDireccionDesdePunto(punto, signal, aproximada);
  }

  private async actualizarDireccionDesdePunto(punto: Coordenadas, signal: AbortSignal, aproximada = false) {
    this.completarDireccionDelPunto = true;
    const solicitarDireccion = () => {
      this.avisoUbicacion.set('Escribe la calle y el número de este punto.');
    };
    if (!this.apiKey) {
      solicitarDireccion();
      return;
    }
    this.resolviendoDireccion.set(true);
    try {
      const direccion = await buscarDireccionCercana(punto, this.apiKey, signal, aproximada);
      if (signal.aborted) return;
      if (direccion && direccion.length <= 255) {
        this.direccion.set(direccion);
      } else {
        solicitarDireccion();
      }
    } catch {
      if (!signal.aborted) solicitarDireccion();
    } finally {
      if (!signal.aborted) this.resolviendoDireccion.set(false);
    }
  }

  private enfocarMapa() {
    afterNextRender(() => {
      this.lienzoMapa().nativeElement.focus();
    }, { injector: this.injector });
  }

  private mostrarUbicacion(punto: Coordenadas, zoom = ZOOM_ENTRADA, guardarCentro = true) {
    this.ubicacionSugerida = punto;
    this.zoomSugerido = zoom;
    this.usarCentroMapa.set(guardarCentro);
    if (this.mapaGoogle) {
      this.mapaGoogle.setCenter(this.ubicacionSugerida);
      this.mapaGoogle.setZoom(zoom);
    } else if (this.mapa) {
      this.mapa.setView(this.ubicacionSugerida, zoom);
    } else {
      this.abrirMapa();
    }
  }

  abrirMapa() {
    if (this.mapaAbierto()) return;
    this.mapaAbierto.set(true);
    afterNextRender(() => void this.iniciarMapa(), { injector: this.injector });
  }

  private async iniciarMapa() {
    try {
      if (this.googleMapsKey) {
        await this.iniciarMapaGoogle();
        return;
      }
      const { default: leaflet } = await import('leaflet');
      if (this.destroy.destroyed) return;
      const centro = this.ubicacionSugerida ?? this.punto();
      const mapa = leaflet.map(this.lienzoMapa().nativeElement, {
        center: centro ?? COMAS, zoom: this.ubicacionSugerida ? this.zoomSugerido : centro ? ZOOM_ENTRADA : 14,
        scrollWheelZoom: false, zoomControl: false, inertia: false
      });
      this.mapa = mapa;
      leaflet.control.zoom({ zoomInTitle: 'Acercar', zoomOutTitle: 'Alejar' }).addTo(mapa);
      mapa.attributionControl.setPrefix(false);
      const actualizarZoom = () => this.zoomEntrada.set(mapa.getZoom() >= 16);
      mapa.on('zoomend', actualizarZoom);
      mapa.on('dragstart', () => this.cancelarUbicacion());
      mapa.on('dragend', () => this.seleccionarPuntoMapa(mapa.getCenter().wrap()));
      mapa.on('click', ({ latlng }) => {
        if (this.zoomEntrada()) {
          this.cancelarUbicacion();
          mapa.panTo(latlng, { animate: false });
          this.seleccionarPuntoMapa(latlng.wrap());
        }
      });
      const tiles = leaflet.tileLayer('https://maps.geoapify.com/v1/tile/osm-bright/{z}/{x}/{y}.png?apiKey=' + encodeURIComponent(this.apiKey), {
        maxZoom: 20,
        attribution: '<a href="https://www.geoapify.com/">Geoapify</a> · <a href="https://www.openstreetmap.org/copyright">© OpenStreetMap</a> · <a href="https://openmaptiles.org/">© OpenMapTiles</a>'
      });
      const timer = window.setTimeout(() => this.estadoMapa.set('error'), 12000);
      this.destroy.onDestroy(() => window.clearTimeout(timer));
      tiles.on('tileload', () => {
        window.clearTimeout(timer);
        this.estadoMapa.set('listo');
      });
      tiles.on('load', () => {
        if (this.estadoMapa() === 'cargando') {
          window.clearTimeout(timer);
          this.estadoMapa.set('error');
        }
      });
      tiles.addTo(mapa);
      actualizarZoom();
    } catch {
      if (!this.destroy.destroyed) this.estadoMapa.set('error');
    }
  }

  private async iniciarMapaGoogle() {
    const { Map: GoogleMap } = await cargarMapaGoogle(this.googleMapsKey);
    if (this.destroy.destroyed) return;
    const centro = this.ubicacionSugerida ?? this.punto();
    const mapa = new GoogleMap(this.lienzoMapa().nativeElement, {
      center: centro ?? COMAS, zoom: this.ubicacionSugerida ? this.zoomSugerido : centro ? ZOOM_ENTRADA : 14,
      disableDefaultUI: true, zoomControl: true, clickableIcons: false,
      gestureHandling: 'greedy', scrollwheel: false
    });
    this.mapaGoogle = mapa;
    const actualizarZoom = () => this.zoomEntrada.set((mapa.getZoom() ?? 0) >= 16);
    const timer = window.setTimeout(() => this.estadoMapa.set('error'), 12000);
    const controles = [
      mapa.addListener('zoom_changed', actualizarZoom),
      mapa.addListener('dragstart', () => this.cancelarUbicacion()),
      mapa.addListener('dragend', () => this.seleccionarPuntoMapa(mapa.getCenter()?.toJSON())),
      mapa.addListener('click', ({ latLng }) => {
        if (this.zoomEntrada() && latLng) {
          this.cancelarUbicacion();
          const punto = latLng.toJSON();
          mapa.setCenter(punto);
          this.seleccionarPuntoMapa(punto);
        }
      }),
      mapa.addListener('tilesloaded', () => {
        window.clearTimeout(timer);
        this.estadoMapa.set('listo');
      })
    ];
    this.destroy.onDestroy(() => {
      window.clearTimeout(timer);
      controles.forEach(control => control.remove());
    });
    actualizarZoom();
  }

  private seleccionarPuntoMapa(centro?: Coordenadas) {
    if (!centro || !this.zoomEntrada()) return;
    this.cerrarSugerencias();
    this.cancelarUbicacion();
    this.aviso.set('');
    const conservarDireccion = this.direccionElegidaEnBusqueda && Boolean(this.direccion().trim());
    this.entradaPorMarcar.set(false);
    this.quitarPunto();
    const punto = { lat: centro.lat, lng: centro.lng };
    this.punto.set(punto);
    if (conservarDireccion) {
      this.direccionElegidaEnBusqueda = true;
      this.completarDireccionDelPunto = true;
      return;
    }
    this.direccion.set('');
    const solicitud = new AbortController();
    this.solicitudUbicacion = solicitud;
    void this.actualizarDireccionDesdePunto(punto, solicitud.signal);
  }

  confirmarPuntoVisible() {
    if (this.estadoMapa() !== 'listo' || this.resolviendoDireccion()) return;
    this.seleccionarPuntoMapa(this.mapaGoogle?.getCenter()?.toJSON() ?? this.mapa?.getCenter().wrap());
  }

  private quitarPunto() {
    this.entradaPorMarcar.set(false);
    this.edificioLocalizado.set(false);
    this.completarDireccionDelPunto = false;
    this.direccionElegidaEnBusqueda = false;
    this.punto.set(null);
    this.ubicacionSugerida = undefined;
    this.usarCentroMapa.set(false);
  }

  confirmar() {
    const direccion = this.direccion().trim();
    const referencia = this.referencia().trim();
    if (this.resolviendoDireccion() || this.faltaPuntoEntrada()
      || !direccion || direccion.length > 255 || referencia.length > 255) return;
    this.cancelarUbicacion();
    let punto = this.punto();
    if (this.usarCentroMapa() && this.estadoMapa() === 'listo' && this.zoomEntrada()) {
      const centro = this.mapaGoogle?.getCenter()?.toJSON() ?? this.mapa?.getCenter().wrap();
      if (centro) punto = { lat: centro.lat, lng: centro.lng };
    }
    this.guardar.emit({ direccion, referencia, punto });
  }

  faltaPuntoEntrada() {
    return this.entradaPorMarcar() && this.estadoMapa() !== 'error';
  }
}
