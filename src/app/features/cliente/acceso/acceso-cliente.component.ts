import { mostrarAvisoCliente } from '../cliente-aviso';
import { ChangeDetectorRef, Component, DestroyRef, OnInit } from '@angular/core';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { finalize, timeout, TimeoutError } from 'rxjs';
import { FormsModule } from '@angular/forms'; 
import { ClienteService } from '../cliente.service'; 

@Component({
  selector: 'app-cliente',
  standalone: true,
  imports: [RouterModule, FormsModule], 
  templateUrl: './acceso-cliente.component.html',
  styleUrls: ['./acceso-cliente.component.css']
})
export class AccesoClienteComponent implements OnInit {
  // Modelos
  correo: string = '';
  password: string = '';
  
  // Estados UI
  mostrarContrasena = false;
  loggingIn = false;

  loginError = '';

  constructor(
    private readonly router: Router,
    private readonly route: ActivatedRoute,
    private readonly clienteService: ClienteService,
    private readonly cdr: ChangeDetectorRef,
    private readonly destroyRef: DestroyRef
  ) {}

  get destino() {
    return this.route.snapshot.queryParamMap.get('volver') === 'carrito' ? '/carrito' : '/';
  }

  ngOnInit() {
    const correoRegistrado: unknown = this.router.currentNavigation()?.extras.state?.['correoRegistrado'];
    if (typeof correoRegistrado === 'string') {
      this.correo = correoRegistrado;
    }

    // Si vienes de recuperar contraseña
    const passCambiado = localStorage.getItem('passwordCambiado');
    if (passCambiado === 'true') {
      localStorage.removeItem('passwordCambiado');
      this.notify('¡Éxito!', 'Tu contraseña ha sido actualizada.', 'success', 3000);
    }
    
    // Si ya está logueado, lo mandamos al menú
    if (this.clienteService.estaLogueado()) {
        void this.router.navigate([this.destino]);
    }
  }

  togglePassword() {
    this.mostrarContrasena = !this.mostrarContrasena;
  }

  iniciarSesion() {
    if (this.loggingIn) return;

    const correo = this.correo.trim();
    const password = this.password.trim();

    if (!correo || !password) {
      this.notify('Campos incompletos', 'Por favor completa correo y contraseña.', 'warn', 2600);
      return;
    }

    this.loginError = '';
    this.loggingIn = true;
    this.mostrarContrasena = false;

    this.clienteService.login({ correo, contrasena: password })
      .pipe(
        timeout({ first: 12000 }),
        takeUntilDestroyed(this.destroyRef),
        finalize(() => {
          this.loggingIn = false;
          this.cdr.markForCheck();
        })
      )
      .subscribe({
        next: () => {
          this.notify('Sesión iniciada', '', 'success', 2800);
          void this.router.navigate([this.destino]);
        },
        error: (error) => {
          if (error instanceof TimeoutError) {
            this.loginError = 'El servidor tardó demasiado en responder. Intenta de nuevo.';
          } else if (error.status === 429) {
            this.loginError = error.error?.mensaje || 'Demasiados intentos. Intenta de nuevo en unos minutos.';
          } else if (error.status === 403) {
            this.loginError = 'El servidor rechazó la solicitud. Intenta de nuevo.';
          } else if ([401, 404].includes(error.status)) {
            this.loginError = 'El correo o la contraseña son incorrectos.';
          } else {
            this.loginError = 'No pudimos iniciar sesión. Intenta de nuevo.';
          }
        }
      });
  }

  // --- SISTEMA DE NOTIFICACIONES ---
  private notify(title: string, message = '', type: 'success' | 'error' | 'warn' = 'success', timeout = 1800) {
    mostrarAvisoCliente(title, message, type, timeout);
  }
}
