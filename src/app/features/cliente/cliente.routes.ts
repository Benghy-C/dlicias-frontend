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
];
