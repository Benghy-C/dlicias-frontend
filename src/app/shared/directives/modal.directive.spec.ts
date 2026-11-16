import { Component, provideZonelessChangeDetection, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ModalDirective } from './modal.directive';

@Component({
  imports: [ModalDirective],
  template: `
    <button type="button" (click)="abierto.set(true)">Abrir</button>
    @if (abierto()) {
      <dialog appModal (dismissed)="abierto.set(false)">
        <button type="button" autofocus>Cerrar</button>
      </dialog>
    }
  `
})
class ModalTestComponent {
  readonly abierto = signal(false);
}

describe('ModalDirective', () => {
  it('abre un diálogo modal, enfoca el contenido y devuelve el foco al cerrar', async () => {
    TestBed.configureTestingModule({
      imports: [ModalTestComponent],
      providers: [provideZonelessChangeDetection()]
    });
    const fixture = TestBed.createComponent(ModalTestComponent);
    fixture.detectChanges();
    const host: HTMLElement = fixture.nativeElement;
    const trigger = host.querySelector('button')!;
    trigger.focus();
    trigger.click();
    await fixture.whenStable();

    const dialog = host.querySelector('dialog')!;
    expect(dialog.matches(':modal')).toBeTrue();
    expect(document.activeElement).toBe(dialog.querySelector('button'));

    const cancel = new Event('cancel', { cancelable: true });
    dialog.dispatchEvent(cancel);
    await fixture.whenStable();
    expect(cancel.defaultPrevented).toBeTrue();
    expect(host.querySelector('dialog')).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });
});
