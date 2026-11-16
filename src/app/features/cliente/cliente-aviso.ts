type TipoAviso = 'success' | 'error' | 'warn';

const iconos: Record<TipoAviso, string> = {
  success: 'bi-check-lg',
  error: 'bi-x-circle',
  warn: 'bi-exclamation-lg',
};

export function mostrarAvisoCliente(titulo: string, mensaje: string, tipo: TipoAviso, duracion: number) {
  let contenedor = document.querySelector('.app-toasts');
  if (!contenedor) {
    contenedor = document.createElement('div');
    contenedor.className = 'app-toasts';
    document.body.append(contenedor);
  }

  const aviso = document.createElement('div');
  aviso.className = `app-toast cliente-toast ${tipo}`;

  const icono = document.createElement('span');
  icono.className = 'icon';
  icono.setAttribute('aria-hidden', 'true');
  const simbolo = document.createElement('i');
  simbolo.className = `bi ${iconos[tipo]}`;
  icono.append(simbolo);

  const contenido = document.createElement('div');
  contenido.setAttribute('role', tipo === 'error' ? 'alert' : 'status');
  const encabezado = document.createElement('p');
  encabezado.className = 'title';
  encabezado.textContent = titulo;
  contenido.append(encabezado);

  if (mensaje) {
    const detalle = document.createElement('p');
    detalle.className = 'msg';
    detalle.textContent = mensaje;
    contenido.append(detalle);
  }

  aviso.append(icono, contenido);
  contenedor.append(aviso);
  requestAnimationFrame(() => aviso.classList.add('show'));

  let temporizador: number;
  const ocultar = () => {
    window.clearTimeout(temporizador);
    if (aviso.classList.contains('hide')) return;
    aviso.classList.add('hide');
    window.setTimeout(() => aviso.remove(), 200);
  };
  const reanudar = () => {
    if (!aviso.matches(':hover, .hide')) {
      window.clearTimeout(temporizador);
      temporizador = window.setTimeout(ocultar, duracion);
    }
  };

  aviso.addEventListener('pointerenter', () => window.clearTimeout(temporizador));
  aviso.addEventListener('pointerleave', reanudar);
  temporizador = window.setTimeout(ocultar, duracion);
}
