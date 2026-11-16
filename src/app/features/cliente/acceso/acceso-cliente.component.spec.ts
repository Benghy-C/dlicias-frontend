import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { provideRouter, Router } from '@angular/router';
import { NEVER, of, throwError } from 'rxjs';

import { AccesoClienteComponent } from './acceso-cliente.component';
import { ClienteService } from '../cliente.service';

describe('Cliente', () => {
  let component: AccesoClienteComponent;
  let fixture: ComponentFixture<AccesoClienteComponent>;
  let service: jasmine.SpyObj<ClienteService>;

  beforeEach(async () => {
    service = jasmine.createSpyObj<ClienteService>('ClienteService', ['login', 'estaLogueado']);
    service.estaLogueado.and.returnValue(false);
    await TestBed.configureTestingModule({
      imports: [AccesoClienteComponent],
      providers: [
        provideRouter([]),
        provideZonelessChangeDetection(),
        { provide: ClienteService, useValue: service },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(AccesoClienteComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    component.correo = 'prueba@example.invalid';
    component.password = 'SoloPrueba123!';
  });

  it('libera el botón y permite reintentar si el servidor no responde', () => {
    service.login.and.returnValue(NEVER);
    jasmine.clock().install();
    try {
      component.iniciarSesion();
      expect(component.loggingIn).toBeTrue();
      component.iniciarSesion();
      expect(service.login).toHaveBeenCalledTimes(1);

      jasmine.clock().tick(12001);
      expect(component.loggingIn).toBeFalse();
      expect(component.loginError).toContain('tardó demasiado');

      service.login.and.returnValue(throwError(() => ({ status: 401 })));
      component.iniciarSesion();
      expect(service.login).toHaveBeenCalledTimes(2);
      expect(component.loggingIn).toBeFalse();
      expect(component.loginError).toContain('incorrectos');
    } finally {
      jasmine.clock().uninstall();
    }
  });

  it('redirige al menú al iniciar sesión', () => {
    service.login.and.returnValue(of({}));
    const navigate = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);

    component.iniciarSesion();

    expect(component.loggingIn).toBeFalse();
    expect(navigate).toHaveBeenCalledOnceWith(['/']);
    document.querySelector('.app-toasts')?.remove();
  });
});
