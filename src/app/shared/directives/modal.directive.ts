import { afterNextRender, DestroyRef, Directive, ElementRef, inject, output } from '@angular/core';

@Directive({
  selector: 'dialog[appModal]',
  host: {
    '(cancel)': 'cancelar($event)',
    '(pointerdown)': 'iniciarPulsacion($event)',
    '(pointerup)': 'terminarPulsacion($event)'
  }
})
export class ModalDirective {
  readonly dismissed = output<void>();
  private readonly dialog = inject<ElementRef<HTMLDialogElement>>(ElementRef).nativeElement;
  private pointerId: number | undefined;
  private previousFocus: HTMLElement | undefined;

  constructor() {
    afterNextRender(() => {
      if (!this.dialog.isConnected || this.dialog.open) return;
      const trigger = this.dialog.ownerDocument.activeElement;
      this.previousFocus = trigger instanceof HTMLElement ? trigger : undefined;
      this.dialog.showModal();
    });
    inject(DestroyRef).onDestroy(() => {
      this.dialog.close();
      const trigger = this.previousFocus;
      queueMicrotask(() => {
        if (trigger?.isConnected && this.dialog.ownerDocument.activeElement === this.dialog.ownerDocument.body) {
          trigger.focus({ preventScroll: true });
        }
      });
    });
  }

  cancelar(event: Event): void {
    event.preventDefault();
    this.dismissed.emit();
  }

  iniciarPulsacion(event: PointerEvent): void {
    this.pointerId = this.enFondo(event) ? event.pointerId : undefined;
  }

  terminarPulsacion(event: PointerEvent): void {
    const cerrar = this.pointerId === event.pointerId && this.enFondo(event);
    this.pointerId = undefined;
    if (cerrar) this.dismissed.emit();
  }

  private enFondo(event: PointerEvent): boolean {
    if (event.target !== this.dialog) return false;
    const { left, right, top, bottom } = this.dialog.getBoundingClientRect();
    return event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom;
  }
}
