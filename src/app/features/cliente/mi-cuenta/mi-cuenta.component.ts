import { ModalDirective } from '../../../shared/directives/modal.directive';
import { mostrarAvisoCliente } from '../cliente-aviso';
import { ClienteNavComponent } from '../components/cliente-nav/cliente-nav.component';
import { ClienteFooterComponent } from '../components/cliente-footer/cliente-footer.component';
import { Component, ElementRef, ViewChild, OnInit, ChangeDetectorRef } from '@angular/core';
import { Router } from '@angular/router';
import { HttpClient } from '@angular/common/http';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { finalize } from 'rxjs/operators';
import { ClienteService } from '../cliente.service';
import { FormsModule } from '@angular/forms';
import { environment } from 'src/environments/environment';

@Component({
  selector: 'app-infocliente',
  standalone: true,
  templateUrl: './mi-cuenta.component.html',
  styleUrls: ['../styles/cliente-portal.css', './mi-cuenta.component.css'],
  imports: [ClienteNavComponent, ClienteFooterComponent, ModalDirective, CommonModule, RouterModule, FormsModule]
})
export class MiCuentaComponent implements OnInit {

  mostrarModalPassword = false;
  passActual: string = '';
  passNueva: string = '';
  passConfirmar: string = '';

  cliente: any = {};
  /** Direcciones y RUC usados en pedidos anteriores (se reutilizan en el carrito). */
  direccionesRecientes: { direccion: string; referencia: string | null }[] = [];
  facturacion: { ruc: string; razonSocial: string; direccion: string | null } | null = null;
  modoEdicion = false;
  guardando = false;
  
  mostrarPassActual: boolean = false;
  mostrarPassNueva: boolean = false;
  mostrarPassConfirmar: boolean = false;
  
  mostrarModalEliminar = false;
  mostrarModalLogout = false;

  @ViewChild('nombreInput') nombreInput!: ElementRef;
  @ViewChild('apellidoInput') apellidoInput!: ElementRef;
  @ViewChild('telefonoInput') telefonoInput!: ElementRef;
  @ViewChild('direccionInput') direccionInput!: ElementRef;
  @ViewChild('referenciaInput') referenciaInput!: ElementRef;
  @ViewChild('direccion2Input') direccion2Input!: ElementRef;

  constructor(private readonly router: Router, private readonly http: HttpClient, private readonly cdr: ChangeDetectorRef, private readonly clienteService: ClienteService) {}

  ngOnInit() {
    const clienteGuardado = localStorage.getItem('cliente');
    if (clienteGuardado) {
      this.cliente = JSON.parse(clienteGuardado);
      this.cargarDatosFrecuentes();
    } else {
      this.notify('Sesión requerida', 'Inicia sesión para ver tu información.', 'warn', 2600);
      void this.router.navigate(['/']); 
    }
  }

  private cargarDatosFrecuentes() {
    if (!this.cliente?.id) return;
    this.http.get<{ direcciones: { direccion: string; referencia: string | null }[];
      factura: { ruc: string; razonSocial: string; direccion: string | null } | null }>(
      `${environment.apiUrl}/pedidos/datos-frecuentes/${this.cliente.id}`).subscribe({
      next: datos => {
        this.direccionesRecientes = datos.direcciones ?? [];
        this.facturacion = datos.factura;
        this.cdr.markForCheck();
      },
      error: () => { /* Sección opcional. */ },
    });
  }

  activarEdicion() {
    if (this.guardando) return;
    this.modoEdicion = !this.modoEdicion;
    this.cdr.detectChanges();
  }

  guardarCambios() {
    if (!this.modoEdicion || this.guardando) return;

    this.guardando = true;
    this.modoEdicion = false;
    this.cdr.detectChanges();

    const nuevoCliente = {
      ...this.cliente,
      nombre: this.nombreInput.nativeElement.value.trim(),
      apellido: this.apellidoInput.nativeElement.value.trim(),
      telefono: this.telefonoInput.nativeElement.value.trim(),
      direccion: this.direccionInput.nativeElement.value.trim(),
      referencia: this.referenciaInput.nativeElement.value.trim(),
      direccion2: this.direccion2Input.nativeElement.value.trim()
    };

    if (!this.cliente.id) {
      this.notify('No se pudo actualizar', 'Faltan datos del cliente.', 'error', 3200);
      this.guardando = false;
      return;
    }

    this.http.put(`${environment.apiUrl}/clientes/${this.cliente.id}`, nuevoCliente)
      .pipe(finalize(() => {
        this.guardando = false;
        this.cdr.detectChanges();
      }))
      .subscribe({
        next: () => {
          this.cliente = nuevoCliente;
          localStorage.setItem('cliente', JSON.stringify(nuevoCliente));
          this.notify('Datos actualizados', 'Se guardaron correctamente.', 'success', 2000);
        },
        error: (error) => {
          console.error('Error al actualizar datos:', error);
          this.notify('Error al guardar', 'Inténtalo de nuevo en unos segundos.', 'error', 3200);
          this.modoEdicion = true; 
        }
      });
  }

  // Eliminacion de cuenta
  passEliminar = '';
  errorEliminar = '';

  confirmarEliminacion() {
    this.passEliminar = '';
    this.errorEliminar = '';
    this.mostrarModalEliminar = true;
  }
  cancelarEliminacion() { this.mostrarModalEliminar = false; }

  ejecutarEliminarCuenta() {
    if (this.guardando || !this.cliente?.id) return;
    if (!this.passEliminar) {
      this.errorEliminar = 'Ingresa tu contraseña para confirmar.';
      return;
    }
    this.guardando = true;
    this.errorEliminar = '';
    this.cdr.detectChanges();

    // Se confirma con la contraseña: así nadie puede borrar la cuenta desde una sesión abierta ajena.
    this.http.post(`${environment.apiUrl}/clientes/eliminar-cuenta`, { id: this.cliente.id, contrasena: this.passEliminar }, { responseType: 'text' })
      .pipe(finalize(() => { this.guardando = false; this.cdr.detectChanges(); }))
      .subscribe({
        next: () => {
          this.mostrarModalEliminar = false;
          this.clienteService.logout();
          this.notify('Cuenta eliminada', 'Tu cuenta fue eliminada correctamente.', 'success', 2200);
          void this.router.navigate(['/']);
        },
        error: (err) => {
          if (err.status === 401) {
            this.errorEliminar = 'La contraseña no es correcta.';
          } else if (err.status === 429) {
            this.errorEliminar = 'Demasiados intentos. Intenta de nuevo en unos minutos.';
          } else {
            this.errorEliminar = 'No se pudo eliminar la cuenta. Inténtalo de nuevo más tarde.';
          }
          this.cdr.detectChanges();
        }
      });
  }
  
  // Cambio de contraseña modal
  abrirModalPassword() {
    this.passActual = '';
    this.passNueva = '';
    this.passConfirmar = '';
    
    this.mostrarPassActual = false;
    this.mostrarPassNueva = false;
    this.mostrarPassConfirmar = false;

    this.mostrarModalPassword = true;
  }

  cancelarPassword() {
    this.mostrarModalPassword = false;
  }
  
  private validarContrasenaSegura(pass: string): boolean {
    const regex = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[!@#$%^&*]).{8,}$/;
    return regex.test(pass);
  }

  ejecutarCambioPassword() {
    if (!this.passActual || !this.passNueva || !this.passConfirmar) {
        this.notify('Atención', 'Todos los campos son obligatorios', 'warn');
        return;
    }

    if (this.passNueva.includes(' ') || this.passConfirmar.includes(' ')) {
        this.notify('Atención', 'La contraseña no puede contener espacios.', 'warn');
        return;
    }

    if (!this.validarContrasenaSegura(this.passNueva)) {
        this.notify('Contraseña débil', 'Mínimo 8 caracteres, mayúscula, minúscula, número y símbolo.', 'warn');
        return;
    }

    if (this.passNueva !== this.passConfirmar) {
        this.notify('Atención', 'Las nuevas contraseñas no coinciden.', 'warn');
        return;
    }

    if (this.passNueva.toLowerCase().includes(this.cliente.nombre.toLowerCase()) ||
        this.passNueva.toLowerCase().includes(this.cliente.apellido.toLowerCase()) ||
        this.passNueva.toLowerCase().includes(this.cliente.correo.split('@')[0].toLowerCase())) {
        this.notify('Seguridad', 'La contraseña no debe incluir tu nombre, apellido o correo.', 'warn');
        return;
    }

    const datosCambio = {
        id: this.cliente.id,
        contrasenaActual: this.passActual,
        contrasenaNueva: this.passNueva
    };

    this.clienteService.cambiarContrasenaPerfil(datosCambio).subscribe({
        next: () => {
            this.notify('Éxito', 'Contraseña actualizada correctamente', 'success');
            this.mostrarModalPassword = false;
            this.passActual = '';
            this.passNueva = '';
            this.passConfirmar = '';
            this.cdr.detectChanges(); 
        },
        error: (err) => {
            console.error(err);
            if(err.status === 401) {
                this.notify('Error', 'La contraseña actual es incorrecta', 'error');
            } else {
                this.notify('Error', 'No se pudo actualizar la contraseña', 'error');
            }
        }
    });
  }

  togglePassActual() { this.mostrarPassActual = !this.mostrarPassActual; }
  togglePassNueva() { this.mostrarPassNueva = !this.mostrarPassNueva; }
  togglePassConfirmar() { this.mostrarPassConfirmar = !this.mostrarPassConfirmar; }

  abrirModalLogout() { this.mostrarModalLogout = true; }
  cancelarLogout() { this.mostrarModalLogout = false; }
  
  confirmarLogout() {
    this.mostrarModalLogout = false;

    this.clienteService.logout(); 

    this.notify('Sesión cerrada', '', 'success', 1400);
    void this.router.navigate(['/']); 
  }

  // Navegacion

  private notify(title: string, message = '', type: 'success' | 'error' | 'warn' = 'success', timeout = 1800) {
    mostrarAvisoCliente(title, message, type, timeout);
  }
}
