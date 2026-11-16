import { environment } from 'src/environments/environment';
export interface Coordenadas {
  lat: number;
  lng: number;
}

interface ResultadoGeoapify {
  lat: number;
  lon: number;
  formatted: string;
  address_line1?: string;
  address_line2?: string;
  housenumber?: string;
  street?: string;
  city?: string;
  district?: string;
  result_type?: string;
  rank?: { confidence?: number; confidence_building_level?: number; match_type?: string };
}

export async function cargarClavesMapa(signal: AbortSignal): Promise<{ apiKey?: string; googleMapsKey?: string }> {
  if (!['localhost', '127.0.0.1', '[::1]'].includes(window.location.hostname)) {
    // En producción las claves llegan desde las variables de entorno de Vercel.
    return { apiKey: environment.geoapifyApiKey || '', googleMapsKey: environment.googleMapsKey || '' };
  }
  const respuesta = await fetch('/geoapify-local/config.json', { cache: 'no-store', signal });
  if (!respuesta.ok || !respuesta.headers.get('content-type')?.includes('application/json')) return {};
  return respuesta.json();
}

export async function buscarDirecciones(texto: string, apiKey: string, signal: AbortSignal) {
  const consulta = texto.replace(/^(jr|gir[oó]n|av|psje|pje|prol|ctra)\.?\s+/i, (_prefijo, abreviatura: string) => {
    const tipos: Record<string, string> = {
      jr: 'Jirón', giron: 'Jirón', girón: 'Jirón', av: 'Avenida', psje: 'Pasaje', pje: 'Pasaje',
      prol: 'Prolongación', ctra: 'Carretera'
    };
    return tipos[abreviatura.toLowerCase()] + ' ';
  });
  const parametros = new URLSearchParams({
    text: consulta, apiKey, lang: 'es', format: 'json', limit: '5',
    filter: 'countrycode:pe', bias: 'proximity:-77.061,-11.944'
  });
  const respuesta = await fetch('https://api.geoapify.com/v1/geocode/autocomplete?' + parametros, {
    signal: AbortSignal.any([signal, AbortSignal.timeout(8000)])
  });
  if (!respuesta.ok) throw new Error('Sugerencias no disponibles');
  const datos: { results?: ResultadoGeoapify[] } = await respuesta.json();
  return (datos.results ?? [])
    .filter(r => r.formatted && Number.isFinite(r.lat) && Number.isFinite(r.lon)
      && r.rank?.confidence !== 0)
    .map(({ lon, ...resultado }) => ({
      ...resultado,
      lng: lon,
      puntoVerificado: resultado.result_type === 'building' && Boolean(resultado.housenumber)
        && resultado.rank?.match_type === 'full_match' && (resultado.rank.confidence_building_level ?? 0) >= 0.95
    }));
}

export type SugerenciaDireccion = Awaited<ReturnType<typeof buscarDirecciones>>[number];

export async function buscarDireccionCercana(punto: Coordenadas, apiKey: string, signal: AbortSignal, soloCalle = false) {
  const parametros = new URLSearchParams({
    lat: String(punto.lat), lon: String(punto.lng), apiKey, lang: 'es', format: 'json', limit: '3'
  });
  const plazo = AbortSignal.any([signal, AbortSignal.timeout(6000)]);
  const consultar = async (calle: boolean) => {
    if (calle) parametros.set('type', 'street');
    const respuesta = await fetch('https://api.geoapify.com/v1/geocode/reverse?' + parametros, { signal: plazo });
    if (!respuesta.ok) throw new Error('Dirección cercana no disponible');
    const datos: { results?: Array<ResultadoGeoapify & {
      street?: string; distance?: number; country_code?: string; result_type?: string;
    }> } = await respuesta.json();
    return datos.results?.find(resultado =>
      resultado.country_code === 'pe' && resultado.street && resultado.formatted
      && (calle ? resultado.result_type === 'street' && !resultado.housenumber
        : resultado.result_type === 'building' && resultado.housenumber)
      && typeof resultado.distance === 'number' && resultado.distance >= 0
      && resultado.distance <= (calle ? 60 : 25)
    )?.formatted;
  };
  if (soloCalle) return consultar(true);
  return await consultar(false) ?? await consultar(true);
}
