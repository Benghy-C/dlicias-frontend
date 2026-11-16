import type { Coordenadas } from './geoapify';

type PosicionGoogle = { toJSON(): Coordenadas };

interface ResultadoGeocodificacion {
  granularity?: string;
  location?: { latitude: number; longitude: number };
  addressComponents?: { longText: string; shortText?: string; types: string[] }[];
}

function normalizarCalle(calle: string) {
  return calle.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
    .replace(/^(?:jr|jiron|giron|av|avenida|calle|ca|pasaje|psje|pje)\.?\s+/, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

export async function verificarEdificioGoogle(
  direccion: string, calle: string, numero: string, zona: Coordenadas, clave: string, signal: AbortSignal
): Promise<Coordenadas | null> {
  const url = new URL('https://geocode.googleapis.com/v4/geocode/address/' + encodeURIComponent(direccion));
  url.search = new URLSearchParams({ languageCode: 'es', regionCode: 'PE' }).toString();
  const respuesta = await fetch(url, {
    headers: {
      'X-Goog-Api-Key': clave,
      'X-Goog-FieldMask': 'results.location,results.granularity,results.addressComponents'
    },
    signal: AbortSignal.any([signal, AbortSignal.timeout(4000)])
  });
  if (!respuesta.ok) return null;
  const datos: { results?: ResultadoGeocodificacion[] } = await respuesta.json();
  const candidatos = (datos.results ?? []).flatMap(resultado => {
    const componente = (tipo: string) => resultado.addressComponents?.find(item => item.types.includes(tipo));
    const { latitude: lat, longitude: lng } = resultado.location ?? {};
    if (resultado.granularity !== 'ROOFTOP'
      || componente('country')?.shortText?.toUpperCase() !== 'PE'
      || componente('street_number')?.longText.trim().toLowerCase() !== numero.toLowerCase()
      || normalizarCalle(componente('route')?.longText ?? '') !== normalizarCalle(calle)
      || typeof lat !== 'number' || typeof lng !== 'number' || !Number.isFinite(lat) || !Number.isFinite(lng)) return [];
    // Limita la coincidencia al entorno de la sugerencia elegida, incluso si hay calles homónimas.
    const distancia = Math.hypot(lat - zona.lat, (lng - zona.lng) * Math.cos(zona.lat * Math.PI / 180)) * 111_320;
    return distancia <= 1000 ? [{ lat, lng }] : [];
  });
  return candidatos.length === 1 ? candidatos[0] : null;
}

export interface VistaMapaGoogle {
  getCenter(): PosicionGoogle | undefined;
  getZoom(): number | undefined;
  setCenter(centro: Coordenadas): void;
  setZoom(zoom: number): void;
  addListener(evento: string, listener: (dato: { latLng?: PosicionGoogle }) => void): { remove(): void };
}

interface LibreriaMapas {
  Map: new (lienzo: HTMLElement, opciones: {
    center: Coordenadas; zoom: number; disableDefaultUI: boolean; zoomControl: boolean;
    clickableIcons: boolean; gestureHandling: 'greedy'; scrollwheel: boolean;
  }) => VistaMapaGoogle;
}

type VentanaGoogle = Window & {
  google?: { maps: { importLibrary(nombre: 'maps'): Promise<LibreriaMapas> } };
  cargarMapaEntrega?: () => void;
};

let carga: Promise<void> | undefined;

export async function cargarMapaGoogle(clave: string) {
  const ventana = window as VentanaGoogle;
  if (!ventana.google?.maps.importLibrary) {
    carga ??= new Promise<void>((resolve, reject) => {
      const script = document.createElement('script');
      const url = new URL('https://maps.googleapis.com/maps/api/js');
      url.search = new URLSearchParams({
        key: clave, loading: 'async', callback: 'cargarMapaEntrega', v: 'weekly', language: 'es', region: 'PE'
      }).toString();
      const timer = window.setTimeout(() => fallar(), 10000);
      const fallar = () => {
        window.clearTimeout(timer);
        script.remove();
        delete ventana.cargarMapaEntrega;
        reject(new Error('Google Maps no está disponible'));
      };
      ventana.cargarMapaEntrega = () => {
        window.clearTimeout(timer);
        delete ventana.cargarMapaEntrega;
        resolve();
      };
      script.async = true;
      script.src = url.href;
      script.onerror = fallar;
      document.head.append(script);
    }).catch(error => {
      carga = undefined;
      throw error;
    });
    await carga;
  }
  if (!ventana.google?.maps.importLibrary) throw new Error('Google Maps no está disponible');
  return ventana.google.maps.importLibrary('maps');
}
