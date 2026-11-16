import { Directive, ElementRef, OnDestroy, OnInit, effect, inject, input, model } from '@angular/core';
import flatpickr from 'flatpickr';
import { Spanish } from 'flatpickr/dist/l10n/es';
import { Instance } from 'flatpickr/dist/types/instance';

/**
 * Selector de fecha u hora con el mismo calendario que Ganancias (flatpickr con la paleta de la marca).
 *
 *   <input appSelectorFecha [(valor)]="fecha" [minimo]="hoy">            → valor "AAAA-MM-DD", se ve "25/12/2026"
 *   <input appSelectorFecha modo="hora" [(valor)]="dia.apertura">         → valor "HH:mm", se ve "6:00 p. m."
 */
@Directive({
  selector: 'input[appSelectorFecha]',
  standalone: true,
})
export class SelectorFechaDirective implements OnInit, OnDestroy {
  readonly modo = input<'fecha' | 'hora'>('fecha');
  /** Fecha mínima ("AAAA-MM-DD" o "today"). Solo para modo fecha. */
  readonly minimo = input<string | null>(null);
  readonly valor = model<string | null>(null);

  private readonly elemento = inject<ElementRef<HTMLInputElement>>(ElementRef);
  private instancia: Instance | null = null;

  constructor() {
    // Si el valor cambia desde fuera (descartar, copiar a todos), el selector lo refleja.
    effect(() => {
      const valor = this.valor();
      if (!this.instancia) return;
      const actual = this.instancia.input.value;
      if ((valor ?? '') !== actual) this.instancia.setDate(valor || '', false);
    });
    effect(() => {
      const minimo = this.minimo();
      this.instancia?.set('minDate', minimo ?? undefined);
    });
  }

  ngOnInit(): void {
    const hora = this.modo() === 'hora';
    const locale = {
      ...Spanish,
      amPM: ['a. m.', 'p. m.'] as [string, string],
    };
    this.instancia = flatpickr(this.elemento.nativeElement, {
      locale,
      disableMobile: true,
      allowInput: false,
      altInput: true,
      // El campo visible conserva las clases del original (tamaño, estilos de la pantalla).
      altInputClass: this.elemento.nativeElement.className,
      defaultDate: this.valor() || undefined,
      ...(hora
        ? {
            enableTime: true,
            noCalendar: true,
            time_24hr: false,
            minuteIncrement: 15,
            dateFormat: 'H:i',
            altFormat: 'h:i K',
          }
        : {
            dateFormat: 'Y-m-d',
            altFormat: 'd/m/Y',
            minDate: this.minimo() ?? undefined,
          }),
      onChange: (_fechas, texto) => this.valor.set(texto || null),
    }) as Instance;
    // Angular aplica los estilos del componente con un atributo _ngcontent-*: el campo que crea flatpickr
    // también lo necesita para verse igual que los demás campos de la pantalla.
    for (const atributo of Array.from(this.elemento.nativeElement.attributes)) {
      if (atributo.name.startsWith('_ngcontent')) this.instancia.altInput?.setAttribute(atributo.name, '');
    }
    this.instancia.altInput?.classList.add('selector-fecha');
    // El campo visible hereda la etiqueta accesible del original.
    const etiqueta = this.elemento.nativeElement.getAttribute('aria-label');
    if (etiqueta) this.instancia.altInput?.setAttribute('aria-label', etiqueta);
    const id = this.elemento.nativeElement.id;
    if (id && this.instancia.altInput) {
      this.elemento.nativeElement.removeAttribute('id');
      this.instancia.altInput.id = id;
    }
  }

  ngOnDestroy(): void {
    this.instancia?.destroy();
    this.instancia = null;
  }
}
