import { RouterLink } from '@angular/router';
import { ModalDirective } from '../../../shared/directives/modal.directive';
import { environment } from 'src/environments/environment';
import { Component, ChangeDetectorRef, ViewChild, ElementRef, inject } from '@angular/core';
import { AnaliticaService } from '../../../core/analitica/analitica.service';
import { Router } from '@angular/router';
import { HttpClient } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { CommonModule } from '@angular/common';
import { firstValueFrom } from 'rxjs';

@Component({
  selector: 'app-registrar',
  standalone: true,
  imports: [ModalDirective, CommonModule, FormsModule, RouterLink],
  templateUrl: './crear-cuenta.component.html',
  styleUrls: ['../styles/cliente-cuenta.css', './crear-cuenta.component.css'],
})
export class CrearCuentaComponent {

  // Controles de visibilidad de la contraseña.
  @ViewChild('inputContrasena') inputContrasena!: ElementRef<HTMLInputElement>;
  @ViewChild('iconoOjo') iconoOjo!: ElementRef<HTMLElement>;
  @ViewChild('inputConfirmarContrasena') inputConfirmarContrasena!: ElementRef;
  @ViewChild('iconoConfirmarOjo') iconoConfirmarOjo!: ElementRef;

  private readonly baseUrl = environment.apiUrl + '/clientes';

  mostrarConfirmarContrasena: boolean = false;
  mostrarContrasena = false;
  isModalVisible = false;
  modalTitulo = '';
  modalMensaje = '';
  modalIcono: 'success' | 'error' = 'success';
  isToastVisible = false;
  toastMessage = '';
  
  private toastTimer: any = null;
  
  //VARIABLES PARA DOCUMENTO Y CORREO QUE EXISTEN
  documentoExisteError: boolean = false; 
  correoExisteError: boolean = false;
  
  // --- NUEVA VARIABLE DE ESTADO para API EXTERNA RENIEC/SUNAT ---
  documentoError = '';
  documentoAPIValido: boolean = true; 

  tipoDocumentoTexto: string = '';
  telefonoTexto: string = '';
  confirmarContrasena: string = '';
  terminosAceptados: boolean = false;

  cliente = {
    nombre: '',
    apellido: '',
    direccion: null as string | null,
    telefono: 0,
    numeroDocumento: '',
    correo: '',
    contrasena: '',
    tipoDocumento: { id: 1 }
  };

  tiposDocumento = [
    { id: 1, nombreDocumento: 'DNI' },
    { id: 2, nombreDocumento: 'CE' }
  ];

  private readonly analitica = inject(AnaliticaService);

  constructor(private readonly router: Router, private readonly http: HttpClient, private readonly cdr: ChangeDetectorRef) {}

  irALogin(event: Event) {
    event.preventDefault();
    void this.router.navigate(['/iniciar-sesion'], { queryParamsHandling: 'preserve' });
  }

  mostrarModal(tipo: 'success' | 'error', titulo: string, mensaje: string) {
    this.isToastVisible = false; 
    clearTimeout(this.toastTimer);

    this.modalIcono = tipo;
    this.modalTitulo = titulo;
    this.modalMensaje = mensaje;
    this.isModalVisible = true; 
  }

  private correoRegistrado = '';

  cerrarModal() {
    this.isModalVisible = false; 
    if (this.modalIcono === 'success') {
      void this.router.navigate(['/iniciar-sesion'], {
        queryParamsHandling: 'preserve', state: { correoRegistrado: this.correoRegistrado }
      });
    }
  }

  mostrarToast(mensaje: string) {
    clearTimeout(this.toastTimer);

    this.toastMessage = mensaje;
    this.isToastVisible = true;
    this.cdr.detectChanges();

    this.toastTimer = setTimeout(() => {
      this.isToastVisible = false;
      this.cdr.detectChanges();
    }, 3000);
  }

  private validarContrasenaSegura(pass: string): boolean {
    const regex = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[!@#$%^&*]).{8,}$/;
    return regex.test(pass);
  }

  private async verificarCorreoExistente(correo: string): Promise<boolean> {
    try {
      const resultado = await firstValueFrom(this.http.get<boolean>(`${this.baseUrl}/existe/${correo}`));
      return resultado ?? false;
    } catch (error) {
      console.error('Error verificando correo:', error);
      return false;
    }
  }

  private async verificarDocumentoExistente(documento: string): Promise<boolean> {
    try {
      const resultado = await firstValueFrom(this.http.get<boolean>(`${this.baseUrl}/documento/existe/${documento}`));
      return resultado ?? false;
    } catch (error) {
      console.error('Error verificando documento:', error);
      return false;
    }
  }
  
  //FUNCIÓN PARA LLAMAR A TU BACK-END SEGURO
 async consultarDocumentoExistencia(tipo: string, numero: string): Promise<{ valido: boolean, mensaje: string }> {
    const timestamp = Date.now(); 
    const url = `${this.baseUrl}/validar-documento/${tipo}/${numero}?t=${timestamp}`; 
    
    try {
        const respuesta = await firstValueFrom(
            this.http.get<{ valido: boolean, mensaje: string }>(url)
        ); 
        
        return { valido: respuesta.valido, mensaje: respuesta.mensaje };
    } catch (error: any) {
        console.error('Error al llamar al Back-end para validar documento:', error);
        const mensajeError = error.error?.mensaje || 'Error de conexión con el servidor de validación.';
        return { valido: false, mensaje: mensajeError };
    }
}

  actualizarDocumento(input: HTMLInputElement, tipo: string) {
    const valor = input.value;
    const numero = tipo === 'DNI' ? valor.replace(/\D/g, '').slice(0, 8) : valor;
    if (valor !== numero) {
      const cursor = valor.slice(0, input.selectionStart ?? valor.length).replace(/\D/g, '').length;
      input.value = numero;
      input.setSelectionRange(cursor, cursor);
    }
    if (this.cliente.numeroDocumento !== numero) {
      this.documentoError = '';
      this.documentoExisteError = false;
      this.documentoAPIValido = true;
    }
    this.cliente.numeroDocumento = numero;
  }

  pegarDocumento(event: ClipboardEvent, input: HTMLInputElement, tipo: string) {
    if (tipo !== 'DNI' || !event.clipboardData) return;

    event.preventDefault();
    const inicio = input.selectionStart ?? input.value.length;
    const fin = input.selectionEnd ?? inicio;
    const espacio = 8 - (input.value.length - (fin - inicio));
    const digitos = event.clipboardData.getData('text').replace(/\D/g, '').slice(0, espacio);
    if (!digitos) return;

    input.setRangeText(digitos, inicio, fin, 'end');
    this.actualizarDocumento(input, tipo);
  }

  cambiarTipoDocumento(input: HTMLInputElement, tipo: string) {
    this.actualizarDocumento(input, tipo);
    void this.validarDocumentoExistenteEnTiempoReal(input.value, tipo);
  }

  //FUNCION PRINCIPAL DE VALIDACION EN TIEMPO REAL
  async validarDocumentoExistenteEnTiempoReal(numeroDocumento: string, tipoDocumentoTexto: string) {
    const documentoLimpio = numeroDocumento.trim();
    this.documentoError = '';
    this.documentoExisteError = false;
    this.documentoAPIValido = true;

    if (!documentoLimpio) {
      this.cdr.detectChanges();
      return;
    }
    // Validar que se haya seleccionado un tipo de documento
    if (!tipoDocumentoTexto) {
        this.documentoAPIValido = false; 
        this.documentoError = 'Selecciona el tipo de documento.';
        this.cdr.detectChanges();
        return;
    }

    const formatoInvalido = /[^A-Za-z0-9]/.test(documentoLimpio)
      || (tipoDocumentoTexto === 'DNI' && !/^\d{8}$/.test(documentoLimpio))
      || (tipoDocumentoTexto === 'CE' && !/^[A-Za-z0-9]{8,12}$/.test(documentoLimpio));
    if (formatoInvalido) {
      this.documentoAPIValido = false;
      this.documentoError = tipoDocumentoTexto === 'DNI'
        ? 'El DNI debe tener 8 dígitos.'
        : 'El CE debe tener entre 8 y 12 caracteres alfanuméricos.';
      this.cdr.detectChanges();
      return;
    }

    if (tipoDocumentoTexto === 'DNI') {
      const resultado = await this.consultarDocumentoExistencia(tipoDocumentoTexto, documentoLimpio);
      if (!this.esDocumentoActual(documentoLimpio, tipoDocumentoTexto)) return;
      this.documentoAPIValido = resultado.valido;
      if (!resultado.valido) this.documentoError = resultado.mensaje;
    }

    const documentoExiste = await this.verificarDocumentoExistente(documentoLimpio);
    if (!this.esDocumentoActual(documentoLimpio, tipoDocumentoTexto)) return;
    this.documentoExisteError = documentoExiste;
    this.cdr.detectChanges();
  }

  private esDocumentoActual(numero: string, tipo: string): boolean {
    return this.tipoDocumentoTexto === tipo && this.cliente.numeroDocumento.trim() === numero;
  }
  async validarCorreoExistenteEnTiempoReal(correo: string) {
    const correoLimpio = correo.trim();
    
    // Limpiar error si el campo está vacío
    if (!correoLimpio) {
      this.correoExisteError = false;
      this.cdr.detectChanges();
      return;
    }

    // Validar formato básico de correo (para no hacer la llamada si es inválido)
    const regexCorreoReal = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/;
    if (!regexCorreoReal.test(correoLimpio)) {
      this.correoExisteError = false;
      this.cdr.detectChanges();
      return; 
    }

    const correoExiste = await this.verificarCorreoExistente(correoLimpio);
    this.correoExisteError = correoExiste;

    
    this.cdr.detectChanges(); 
  }


  registrarCliente(): void {
    
    const nombre = this.cliente.nombre.trim();
    const apellido = this.cliente.apellido.trim();
    const tipoDocumentoTexto = this.tipoDocumentoTexto.trim();
    const numeroDocumento = this.cliente.numeroDocumento.trim();
    const telefono = this.telefonoTexto.trim();
    const correo = this.cliente.correo.trim();
    const contrasena = this.cliente.contrasena.trim();
    const confirmarContrasena = this.confirmarContrasena.trim();
    const terminosAceptados = this.terminosAceptados;

    // --- VERIFICACIONES FINALES ANTES DE ENVIAR ---
    if (this.documentoExisteError) {
      this.mostrarToast('El número de documento ya está registrado. No puedes continuar.');
      return;
    }

    if (this.correoExisteError) {
      this.mostrarToast('El correo electrónico ya está registrado. No puedes continuar.');
      return;
    }
    
    // --- NUEVA VERIFICACIÓN DE API EXTERNA ---
    if (!this.documentoAPIValido) {
        this.mostrarToast(`El ${tipoDocumentoTexto} ingresado no es válido o no existe. Por favor, revíselo.`);
        return;
    }

    if ([nombre, apellido, tipoDocumentoTexto, numeroDocumento, telefono, correo, contrasena, confirmarContrasena].some(campo => !campo)) {
      this.mostrarToast('Todos los campos marcados con * son obligatorios.');
      return;
    }

    if (!/^[a-zA-ZÁÉÍÓÚáéíóúñÑ ]+$/.test(nombre)) {
      this.mostrarToast('El nombre solo puede contener letras.');
      return;
    }

    if (!/^[a-zA-ZÁÉÍÓÚáéíóúñÑ ]+$/.test(apellido)) {
      this.mostrarToast('El apellido solo puede contener letras.');
      return;
    }


    if (correo.includes(' ')) {
      this.mostrarToast('El correo no debe contener espacios.');
      return;
    }

    const regexCorreoReal = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/;
    if (!regexCorreoReal.test(correo)) {
      this.mostrarToast('Ingrese un correo electrónico válido.');
      return;
    }

    if (/[^A-Za-z0-9]/.test(numeroDocumento)) {
      this.mostrarToast('El documento no debe contener caracteres especiales.');
      return;
    }

    if (tipoDocumentoTexto === 'DNI' && !/^\d{8}$/.test(numeroDocumento)) {
      this.mostrarToast('El DNI debe tener exactamente 8 dígitos.');
      return;
    }

    if (tipoDocumentoTexto === 'CE' && !/^[A-Za-z0-9]{8,12}$/.test(numeroDocumento)) {
      this.mostrarToast('El CE debe tener entre 8 y 12 caracteres alfanuméricos.');
      return;
    }

    const error = this.errorTelefono(telefono)
      ?? this.errorContrasena(contrasena, confirmarContrasena, [nombre, apellido, correo.split('@')[0]]);
    if (error) {
      this.mostrarToast(error);
      return;
    }

    if (!terminosAceptados) {
      this.mostrarToast('Debe aceptar los términos y condiciones.');
      return;
    }

    this.cliente = {
      nombre,
      apellido,
      direccion: null,
      telefono: Number.parseInt(telefono) || 0,
      numeroDocumento: numeroDocumento,
      correo,
      contrasena,
      tipoDocumento: {
        id: tipoDocumentoTexto === 'CE' ? 2 : 1 
      }
    };

    this.http.post(this.baseUrl + '/crear', this.cliente).subscribe({
      next: () => {
        this.correoRegistrado = correo;
        this.analitica.registro(tipoDocumentoTexto === 'CE' ? 'ce' : 'dni');

        this.mostrarModal('success', 'Cuenta creada', 'Inicia sesión para hacer tu primer pedido.');
        this.cdr.detectChanges();
      },
      error: (err) => {
        console.error(err);
        const mensajeError = err.error?.mensaje || err.error?.error || 'Error al registrar el cliente.';
        this.mostrarModal('error', 'No pudimos crear tu cuenta', mensajeError);
        this.cdr.detectChanges();
      }
    });
  }

  private errorTelefono(telefono: string): string | undefined {
    if (!/^\d+$/.test(telefono)) return 'El teléfono solo puede contener números.';
    if (telefono.length === 9 && !telefono.startsWith('9')) return 'El teléfono peruano debe comenzar con 9.';
    if (telefono.length < 9) return 'Ingrese un número de teléfono válido.';
    if (telefono.length > 13) return 'El teléfono es demasiado largo para ser válido.';
    return undefined;
  }

  private errorContrasena(contrasena: string, confirmacion: string, datosPersonales: string[]): string | undefined {
    if (contrasena.includes(' ') || confirmacion.includes(' ')) return 'La contraseña no puede contener espacios.';
    if (!this.validarContrasenaSegura(contrasena)) {
      return 'La contraseña debe tener al menos 8 caracteres, una mayúscula, una minúscula, un número y un símbolo.';
    }
    if (contrasena !== confirmacion) return 'Las contraseñas ingresadas no son iguales.';
    const clave = contrasena.toLowerCase();
    if (datosPersonales.some(dato => clave.includes(dato.toLowerCase()))) {
      return 'La contraseña no debe incluir tu nombre, apellido o correo.';
    }
    return undefined;
  }

  alternarContrasena() {
    this.mostrarContrasena = !this.mostrarContrasena;
    const input = this.inputContrasena.nativeElement;
    const icon = this.iconoOjo.nativeElement;

    if (this.mostrarContrasena) {
      input.type = 'text';
      icon.classList.remove('bi-eye');
      icon.classList.add('bi-eye-slash');
    } else {
      input.type = 'password';
      icon.classList.remove('bi-eye-slash');
      icon.classList.add('bi-eye');
    }
  }

  alternarConfirmarContrasena() {
    this.mostrarConfirmarContrasena = !this.mostrarConfirmarContrasena;

    const input = this.inputConfirmarContrasena.nativeElement;
    const icon = this.iconoConfirmarOjo.nativeElement;

    if (this.mostrarConfirmarContrasena) {
      input.type = 'text';
      icon.classList.remove('bi-eye');
      icon.classList.add('bi-eye-slash');
    } else {
      input.type = 'password';
      icon.classList.remove('bi-eye-slash');
      icon.classList.add('bi-eye');
    }
  }
}
