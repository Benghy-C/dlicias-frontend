type TipoAviso = 'success' | 'error' | 'warn' | 'info';

const iconos: Record<TipoAviso, string> = {
  success: 'bi-check-lg',
  error: 'bi-x-lg',
  warn: 'bi-exclamation-lg',
  info: 'bi-info-lg',
};

export function mostrarAvisoCliente(titulo: string, mensaje: string, tipo: TipoAviso, duracion: number) {
  let contenedor = document.querySelector('.app-toasts');
  if (!contenedor) {
    contenedor = document.createElement('div');
    contenedor.className = 'app-toasts';
    document.body.append(contenedor);
  }

  const aviso = document.createElement('div');
  aviso.className = `app-toast ${tipo}`;
  aviso.style.setProperty('--aviso-duracion', `${duracion}ms`);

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

  const cerrar = document.createElement('button');
  cerrar.type = 'button';
  cerrar.className = 'close';
  cerrar.setAttribute('aria-label', 'Cerrar aviso');
  const equis = document.createElement('i');
  equis.className = 'bi bi-x-lg';
  equis.setAttribute('aria-hidden', 'true');
  cerrar.append(equis);

  const progreso = document.createElement('span');
  progreso.className = 'progress';
  progreso.setAttribute('aria-hidden', 'true');

  aviso.append(icono, contenido, cerrar, progreso);
  contenedor.append(aviso);
  requestAnimationFrame(() => aviso.classList.add('show'));

  // El tiempo se pausa con el mouse encima, igual que la barra de progreso.
  let temporizador: number;
  let restante = duracion;
  let inicio = Date.now();
  const ocultar = () => {
    window.clearTimeout(temporizador);
    if (aviso.classList.contains('hide')) return;
    aviso.classList.add('hide');
    window.setTimeout(() => aviso.remove(), 220);
  };
  const pausar = () => {
    window.clearTimeout(temporizador);
    restante = Math.max(0, restante - (Date.now() - inicio));
  };
  const reanudar = () => {
    if (aviso.classList.contains('hide')) return;
    inicio = Date.now();
    temporizador = window.setTimeout(ocultar, restante);
  };

  cerrar.addEventListener('click', ocultar);

  // Celular: deslizar el aviso hacia abajo lo descarta.
  let inicioY: number | null = null;
  aviso.addEventListener('pointerdown', evento => {
    if (evento.pointerType !== 'touch') return;
    inicioY = evento.clientY;
    aviso.classList.add('arrastrando');
  });
  aviso.addEventListener('pointermove', evento => {
    if (inicioY === null) return;
    const bajada = Math.max(0, evento.clientY - inicioY);
    aviso.style.transform = `translateY(${bajada}px)`;
    aviso.style.opacity = String(Math.max(0.2, 1 - bajada / 120));
  });
  const soltar = (evento: PointerEvent) => {
    if (inicioY === null) return;
    const bajada = evento.clientY - inicioY;
    inicioY = null;
    aviso.classList.remove('arrastrando');
    aviso.style.transform = '';
    aviso.style.opacity = '';
    if (bajada > 40) ocultar();
    else reanudar();
  };
  aviso.addEventListener('pointerup', soltar);
  aviso.addEventListener('pointercancel', soltar);
  aviso.addEventListener('pointerenter', pausar);
  aviso.addEventListener('pointerleave', reanudar);
  temporizador = window.setTimeout(ocultar, duracion);
}
