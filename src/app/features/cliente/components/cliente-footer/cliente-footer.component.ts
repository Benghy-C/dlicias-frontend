import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { environment } from 'src/environments/environment';

@Component({
  selector: 'app-cliente-footer',
  imports: [RouterLink],
  templateUrl: './cliente-footer.component.html',
  styleUrl: './cliente-footer.component.css',
})
export class ClienteFooterComponent {
  protected readonly anio = new Date().getFullYear();
  /** Enlace externo del Libro de Reclamaciones; si no está configurado se usa la página propia. */
  protected readonly libroExterno = environment.libroReclamacionesUrl;
}
