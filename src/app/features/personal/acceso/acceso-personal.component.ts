import { ChangeDetectorRef, Component, DestroyRef } from '@angular/core';
import { Router, RouterModule } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { finalize, timeout, TimeoutError } from 'rxjs';
import { EmpleadoService } from '../empleado.service';
import { areaPersonal } from './personal-access';
import { mostrarAvisoCliente } from '../../cliente/cliente-aviso';

@Component({
  selector: 'app-empleado',
  standalone: true,
  imports: [FormsModule, RouterModule],
  templateUrl: './acceso-personal.component.html',
  styleUrl: './acceso-personal.component.css',
})
export class AccesoPersonalComponent {
  usuarioLogin = '';
  contrasenaHash = '';
  cargando = false;
  mostrarContrasena = false;
  loginError = '';

  constructor(
    private readonly router: Router,
    private readonly empleadoService: EmpleadoService,
    private readonly cdr: ChangeDetectorRef,
    private readonly destroyRef: DestroyRef
  ) {}

  alternarContrasena() {
    this.mostrarContrasena = !this.mostrarContrasena;
  }

  ingresar() {
    if (this.cargando) return;

    const usuario = this.usuarioLogin.trim();
    const contrasena = this.contrasenaHash;

    if (!usuario || !contrasena) {
      mostrarAvisoCliente('Campos incompletos', 'Completa usuario y contraseña.', 'warn', 2600);
      return;
    }

    this.loginError = '';
    this.cargando = true;
    this.mostrarContrasena = false;

    this.empleadoService.login(usuario, contrasena)
      .pipe(
        timeout({ first: 12000 }),
        takeUntilDestroyed(this.destroyRef),
        finalize(() => {
          this.cargando = false;
          this.cdr.markForCheck();
        })
      )
      .subscribe({
        next: () => {
          if (areaPersonal()) {
            mostrarAvisoCliente('Sesión iniciada', '', 'success', 2400);
            void this.router.navigate(['/personal']);
          } else {
            this.loginError = 'Tu cuenta no tiene un área asignada. Consulta con el administrador.';
          }
        },
        error: (error) => {
          if (error instanceof TimeoutError) {
            this.loginError = 'El servidor tardó demasiado en responder. Intenta de nuevo.';
          } else if (error.status === 429) {
            this.loginError = error.error?.mensaje || 'Demasiados intentos. Intenta de nuevo en unos minutos.';
          } else if ([401, 403, 404].includes(error.status)) {
            this.loginError = 'El usuario o la contraseña son incorrectos.';
          } else if (error.status === 0) {
            this.loginError = 'No pudimos conectar con el servidor. Verifica que el backend esté iniciado.';
          } else {
            this.loginError = 'No pudimos iniciar sesión. Intenta de nuevo.';
          }
        }
      });
  }
}
