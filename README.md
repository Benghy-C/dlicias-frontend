# D'licias Fast Food · Frontend

Aplicación Angular del sistema de pedidos y ventas de D'licias Fast Food. Tiene dos partes: el portal donde los clientes piden desde el celular y el panel del personal para salón, cocina, caja, reparto y administración.

![Vistas del sistema: pedido del cliente, chatbot, cocina, caja, reparto y panel del dueño](docs/preview.jpg)

Backend: [dlicias-backend](https://github.com/Benghy-C/dlicias-backend)

## Tecnologías

Angular 20, TypeScript, SCSS, RxJS, Chart.js para estadísticas, WebSocket para pedidos en tiempo real, pruebas con Jasmine y Karma, despliegue en Vercel.

## Funcionalidades

| Módulo | Qué hace |
| --- | --- |
| Carta y carrito | El cliente arma su pedido, elige delivery o recojo y paga con efectivo, Yape o tarjeta. |
| Mi cuenta | Registro, verificación por código, historial y seguimiento de pedidos. |
| Chatbot | Responde dudas sobre la carta y el estado del pedido. |
| Salón y cocina | Registro de pedidos en mesa y pantalla de cocina que recibe los pedidos al instante. |
| Caja | Cobros, comprobantes electrónicos y cuadre por turno. |
| Reparto | Lista de entregas con dirección y confirmación de entrega. |
| Administración | Productos, inventario, empleados, horarios y estadísticas de ventas. |

## Estructura

- `src/app/features/cliente`: carta, carrito y cuenta del cliente.
- `src/app/features/personal`: pantallas de administración, salón, cocina, caja y reparto.
- `src/app/core`: interceptor HTTP y conexión de pedidos en tiempo real.
- `src/app/shared`: componentes reutilizables.

## Ejecución local

Requisitos: Node.js 22 y el [backend](https://github.com/Benghy-C/dlicias-backend) en `http://localhost:8080`.

```bash
npm ci
npm start
```

Abre `http://localhost:4200`.

| Comando | Uso |
| --- | --- |
| `npm test -- --watch=false --browsers=ChromeHeadless` | Ejecuta las pruebas |
| `npm run build` | Genera `dist/dlicias-frontend/browser` para Vercel |

En Vercel se configuran las variables `API_URL` y `WS_URL`.

## Autor

Benghy Castilla · Desarrollador Full Stack
