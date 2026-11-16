# D’licias Fast Food · Frontend

Aplicación Angular para el portal de clientes y el panel de personal.

## Desarrollo local

Usa Node.js 22. Desde esta carpeta, instala las dependencias con `npm ci` y ejecuta `npm start`. Abre <http://localhost:4200>. La API local usa el puerto 8080 por defecto. El [README del proyecto](../README.md) describe cómo iniciar PostgreSQL y el backend.

## Organización

- `src/app/features/cliente` contiene la carta, el carrito y los flujos de cuenta del cliente.
- `src/app/features/personal` contiene las pantallas y servicios de administración, salón, cocina, caja y reparto.
- `src/app/core` contiene el interceptor HTTP y la conexión de pedidos en tiempo real.
- `src/app/shared` contiene componentes reutilizables.
- `src/styles` contiene la paleta y el tema global. Las imágenes públicas se sirven desde `public`.

Cada componente agrupa su archivo TypeScript, plantilla, estilos y pruebas con el mismo nombre base.

## Validación y despliegue

- `npm test -- --watch=false --browsers=ChromeHeadless` ejecuta las pruebas con Chrome instalado.
- `npm run build` genera `dist/dlicias-frontend/browser`, el directorio configurado en Vercel.
- Configura `API_URL` y `WS_URL` en Vercel. Los archivos locales de mapas se leen únicamente al ejecutar `npm start`.
