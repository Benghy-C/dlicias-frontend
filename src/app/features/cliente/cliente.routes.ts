import { Routes } from '@angular/router';
import { MenuComponent } from './menu/menu.component';
import { AccesoClienteComponent } from './acceso/acceso-cliente.component';
import { CrearCuentaComponent } from './crear-cuenta/crear-cuenta.component';
import { MiCuentaComponent } from './mi-cuenta/mi-cuenta.component';
import { CarritoComponent } from './carrito/carrito.component';
import { MisPedidosComponent } from './mis-pedidos/mis-pedidos.component';
import { SolicitarCorreoComponent } from './recuperar-contrasena/solicitar-correo/solicitar-correo.component';
import { ValidarCodigoComponent } from './recuperar-contrasena/validar-codigo/validar-codigo.component';
import { CambiarContrasenaComponent } from './recuperar-contrasena/cambiar-contrasena/cambiar-contrasena.component';
import { LegalComponent } from './legal/legal.component';

export const clienteRoutes: Routes = [
  { path: '', component: MenuComponent },
  { path: 'iniciar-sesion', component: AccesoClienteComponent },
  { path: 'crear-cuenta', component: CrearCuentaComponent },
  { path: 'mi-cuenta', component: MiCuentaComponent },
  { path: 'carrito', component: CarritoComponent },
  { path: 'mis-pedidos', component: MisPedidosComponent },
  { path: 'recuperar-contrasena', component: SolicitarCorreoComponent },
  { path: 'validar-codigo', component: ValidarCodigoComponent },
  { path: 'cambiar-contrasena', component: CambiarContrasenaComponent },
  { path: 'terminos', component: LegalComponent, data: { tipo: 'terminos' }, title: 'Términos y condiciones · D’licias' },
  { path: 'privacidad', component: LegalComponent, data: { tipo: 'privacidad' }, title: 'Política de privacidad · D’licias' },
  { path: 'libro-de-reclamaciones', component: LegalComponent, data: { tipo: 'libro' }, title: 'Libro de Reclamaciones · D’licias' },
];
