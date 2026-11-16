import { provideHttpClient } from '@angular/common/http';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AppComponent } from './app.component';

describe('AppComponent', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AppComponent],
      providers: [provideZonelessChangeDetection(), provideRouter([]), provideHttpClient()]
    }).compileComponents();
  });

  it('contiene la salida para las páginas de Angular', () => {
    const fixture = TestBed.createComponent(AppComponent);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('router-outlet')).not.toBeNull();
  });

  it('muestra el asistente en la portada y lo oculta para el personal', () => {
    const fixture = TestBed.createComponent(AppComponent);
    fixture.componentInstance.verificarVisibilidadChat('/');
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('app-chatbot')).not.toBeNull();

    fixture.componentInstance.verificarVisibilidadChat('/personal/cocina');
    fixture.changeDetectorRef.markForCheck();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('app-chatbot')).toBeNull();
  });
});
