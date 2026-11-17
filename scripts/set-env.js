const fs = require('fs');
const path = require('path');
const { parseEnv } = require('node:util');

const projectRoot = path.resolve(__dirname, '..');
const targetPath = path.join(projectRoot, 'src/environments/environment.ts');
const isVercel = process.env.VERCEL === '1';
const configuredApiUrl = process.env.API_URL?.trim();

if (isVercel && !configuredApiUrl) {
  throw new Error('Falta API_URL en las variables de entorno de Vercel.');
}

const apiUrl = (configuredApiUrl || 'http://localhost:8080').replace(/\/+$/, '');

if (!/^https?:\/\//.test(apiUrl)) {
  throw new Error('API_URL debe comenzar con http:// o https://.');
}

if (isVercel && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(apiUrl)) {
  throw new Error('API_URL no puede apuntar a localhost durante un despliegue en Vercel.');
}

const configuredWsUrl = process.env.WS_URL?.trim();
const wsUrl = (configuredWsUrl || apiUrl.replace(/^http/, 'ws')).replace(/\/+$/, '');

if (!/^wss?:\/\//.test(wsUrl)) {
  throw new Error('WS_URL debe comenzar con ws:// o wss://.');
}

if (isVercel && /^wss?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(wsUrl)) {
  throw new Error('WS_URL no puede apuntar a localhost durante un despliegue en Vercel.');
}

// La web ofrece el pago con tarjeta y el backend decide si está disponible (APP_NIUBIZ_ENABLED y credenciales en Railway).
// ENABLE_NIUBIZ_SANDBOX=false lo oculta por completo en este despliegue.
const onlinePaymentsEnabled = process.env.ENABLE_NIUBIZ_SANDBOX !== 'false';

// Claves de navegador para el mapa de entrega (restríngelas por dominio en Geoapify y Google Cloud).
const geoapifyApiKey = process.env.GEOAPIFY_API_KEY?.trim() || '';
const googleMapsKey = process.env.GOOGLE_MAPS_API_KEY?.trim() || '';
// Enlace al Libro de Reclamaciones virtual (por ejemplo, el de "Tu Libro de Reclamaciones" de Indecopi).
const libroReclamacionesUrl = process.env.LIBRO_RECLAMACIONES_URL?.trim() || '';
// Google Analytics 4 (ID de medición G-...). Sin la variable no se carga la etiqueta, por ejemplo en local.
const gaMeasurementId = process.env.GA_MEASUREMENT_ID?.trim().toUpperCase() || '';

if (gaMeasurementId && !/^G-[A-Z0-9]+$/.test(gaMeasurementId)) {
  throw new Error('GA_MEASUREMENT_ID debe tener el formato G-XXXXXXXXXX.');
}

if (isVercel && !geoapifyApiKey && !googleMapsKey) {
  console.warn('[set-env.js] Sin GEOAPIFY_API_KEY ni GOOGLE_MAPS_API_KEY: el mapa de entrega no estará disponible.');
}

const envConfigFile = `export const environment = {
  production: ${isVercel},
  onlinePaymentsEnabled: ${onlinePaymentsEnabled},
  apiUrl: ${JSON.stringify(apiUrl)},
  wsUrl: ${JSON.stringify(wsUrl)},
  geoapifyApiKey: ${JSON.stringify(geoapifyApiKey)},
  googleMapsKey: ${JSON.stringify(googleMapsKey)},
  libroReclamacionesUrl: ${JSON.stringify(libroReclamacionesUrl)},
  gaMeasurementId: ${JSON.stringify(gaMeasurementId)}
};
`;

if (!fs.existsSync(targetPath) || fs.readFileSync(targetPath, "utf8") !== envConfigFile) {
  fs.writeFileSync(targetPath, envConfigFile);
};
console.log(`[set-env.js] environment.ts generado con apiUrl: ${apiUrl} y wsUrl: ${wsUrl}`);

if (process.argv.includes('--serve') && !isVercel) {
  const localFile = path.join(projectRoot, '.env.geoapify.local');
  const localConfig = fs.existsSync(localFile) ? parseEnv(fs.readFileSync(localFile, 'utf8')) : {};
  const apiKey = localConfig.GEOAPIFY_API_KEY?.trim() || '';
  const googleFile = path.join(projectRoot, '.env.google-maps.local');
  const googleConfig = fs.existsSync(googleFile) ? parseEnv(fs.readFileSync(googleFile, 'utf8')) : {};
  const googleMapsKey = googleConfig.GOOGLE_MAPS_DEMO_KEY?.trim() || '';
  const directory = path.join(projectRoot, '.angular/geoapify-local');
  fs.mkdirSync(directory, { recursive: true });
  fs.writeFileSync(path.join(directory, 'config.json'), JSON.stringify({ apiKey, googleMapsKey }));
}
