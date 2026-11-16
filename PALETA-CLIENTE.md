# Paleta de D’licias para el portal del cliente

La referencia es el inicio de sesión de clientes en `/iniciar-sesion`. La implementación compartida vive en `src/styles/cliente-paleta.css`.

| Variable | Valor original | Uso |
| --- | --- | --- |
| `--cliente-naranja` | `#FF5E00` | Botones principales, selección e iconos de marca. |
| `--cliente-degradado-panel` | `linear-gradient(145deg, #FFAD45 0%, #FF8421 48%, #FF5E00 100%)` | Paneles y bloques destacados. |
| `--cliente-degradado-fondo` | `linear-gradient(135deg, #FFAD45, #FF690F)` | Formas decorativas y fondos secundarios. |
| `--cliente-naranja-texto` | `#D94800` | Acentos de texto del login. Para texto pequeño usa un neutro oscuro cuando lo exija el contraste. |
| `--cliente-naranja-hover` | `#DB4300` | Interacción de botones. |
| `--cliente-fondo` | `#FFFFFF` | Fondo general de las páginas. |
| `--cliente-superficie-interactiva` | `#F5F5F5` | Estados secundarios de los controles. |
| `--cliente-rojo` | `#D00019` | Texto e iconos de error y acciones destructivas. Las validaciones van sobre el fondo del formulario. |
| `--cliente-rojo-hover` | `#BB0017` | Interacción de botones destructivos. |
| `--cliente-campo-fondo` | `#FFFFFF` | Fondo de campos y selectores, incluidos los campos de solo lectura. |
| `--cliente-campo-borde` | `#D4D0CC` | Borde neutro de campos y selectores. |
| `--cliente-borde` | `#EADFD7` | Contornos discretos. |

**Regla del portal del cliente.** Inicio, login, registro, recuperación, carrito, historial y perfil reutilizan estas variables para colores de marca. Usa fondos blancos lisos en las páginas y campos, incluso al autocompletar. Mantén el texto de lectura oscuro sobre blanco y usa texto e iconos blancos sobre fondos naranjas en los componentes del cliente. Conserva los colores semánticos para errores, alertas y confirmaciones.
