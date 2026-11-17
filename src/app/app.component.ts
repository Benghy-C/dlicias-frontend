import { Component, DestroyRef, OnInit, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterOutlet, Router, NavigationEnd } from '@angular/router';
import { ChatbotComponent } from './shared/components/chatbot/chatbot.component';
import { filter } from 'rxjs/operators';
import { ClienteService } from './features/cliente/cliente.service';
import { esRutaPersonal } from './features/personal/acceso/personal-access';
import { AnaliticaService } from './core/analitica/analitica.service';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [RouterOutlet, ChatbotComponent],
  templateUrl: './app.component.html',
  styleUrl: './app.component.css'
})
export class AppComponent implements OnInit {
  mostrarChatbot = false;
  private sesionClienteValidada = false;
  private readonly destroyRef = inject(DestroyRef);

  constructor(
    private readonly router: Router,
    private readonly clienteService: ClienteService,
    analitica: AnaliticaService,
  ) {
    analitica.iniciar();
  }

  ngOnInit() {
    this.router.events.pipe(
      filter(event => event instanceof NavigationEnd),
      takeUntilDestroyed(this.destroyRef)
    ).subscribe(event => {
      const urlActual = event.urlAfterRedirects;
      this.verificarVisibilidadChat(urlActual);
      if (!this.sesionClienteValidada && !esRutaPersonal(this.router, urlActual)) {
        this.sesionClienteValidada = true;
        this.validarUsuarioAlInicio();
      }
    });
  }

  //para validar la sesion del usuario al inicio
  validarUsuarioAlInicio() {
    // Solo validamos si el cliente esta logueado
    if (this.clienteService.estaLogueado()) {
      
      this.clienteService.validarSesion().subscribe({
        next: () => {
          console.log('Sesión validada correctamente.');
        },
        error: () => {
          console.warn('Sesión inválida o usuario no encontrado en BD. Cerrando sesión local...');
          
          this.clienteService.logout(); 
          
          if (!esRutaPersonal(this.router, this.router.url)) void this.router.navigate(['/']);
        }
      });
    }
  }

  verificarVisibilidadChat(url: string) {
    const ruta = url.split(/[?#]/, 1)[0].replace(/\/$/, '').toLowerCase();
    const rutasDeCuenta = [
      '/iniciar-sesion',
      '/crear-cuenta',
      '/recuperar-contrasena',
      '/validar-codigo',
      '/cambiar-contrasena'
    ];
    this.mostrarChatbot = !esRutaPersonal(this.router, url) && !rutasDeCuenta.includes(ruta);
  }
}
