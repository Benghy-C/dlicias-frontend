import { Component, inject } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ClienteNavComponent } from '../components/cliente-nav/cliente-nav.component';
import { ClienteFooterComponent } from '../components/cliente-footer/cliente-footer.component';
import { environment } from 'src/environments/environment';

interface Seccion { titulo: string; parrafos: string[]; }
interface Documento { titulo: string; resumen: string; secciones: Seccion[]; }

const CONTACTO = 'pedidos@dlicias.codeghy.com o al +51 987 654 321';

const DOCUMENTOS: Record<string, Documento> = {
  terminos: {
    titulo: 'Términos y condiciones',
    resumen: 'Reglas para hacer pedidos en la web de D’licias Fast Food.',
    secciones: [
      { titulo: '1. Quiénes somos', parrafos: [
        'D’licias Fast Food es un local de comida rápida ubicado en Calle Paula Quiroz 299, Santa Luzmila, Comas, Lima. Atendemos pedidos en el local y por delivery a través de esta web.',
      ] },
      { titulo: '2. Cuenta de cliente', parrafos: [
        'Para pedir necesitas una cuenta con datos reales. Eres responsable de mantener tu contraseña en reserva y de la información que registras.',
        'Puedes eliminar tu cuenta cuando quieras desde "Mi cuenta".',
      ] },
      { titulo: '3. Pedidos y horario', parrafos: [
        'Recibimos pedidos de lunes a domingo, de 6:00 p. m. a 12:00 a. m. Fuera de ese horario la web no acepta pedidos.',
        'El pedido queda registrado cuando ves su número en "Mis pedidos". Te avisaremos por correo y podrás seguir su estado en tiempo real.',
      ] },
      { titulo: '4. Precios y pagos', parrafos: [
        'Los precios están en soles e incluyen IGV. Puedes pagar en efectivo contra entrega o con tarjeta cuando el pago en línea esté disponible.',
        'Los pagos con tarjeta los procesa Niubiz; D’licias Fast Food no almacena los datos de tu tarjeta.',
      ] },
      { titulo: '5. Comprobantes de pago', parrafos: [
        'Emitimos boleta o factura electrónica según elijas. Para factura debes indicar un RUC activo; validamos la razón social con SUNAT.',
        'El comprobante llega a tu correo y también puedes verlo desde "Mis pedidos".',
      ] },
      { titulo: '6. Delivery', parrafos: [
        'Entregamos dentro de nuestra zona de cobertura, que se verifica al marcar tu punto de entrega en el mapa. Asegúrate de que la dirección y la referencia sean correctas.',
        'Al recibir el pedido, el repartidor puede pedirte tu documento para confirmar la entrega.',
      ] },
      { titulo: '7. Cancelaciones', parrafos: [
        'Puedes cancelar tu pedido desde "Mis pedidos" mientras esté en estado "Recibido". Cuando la cocina empieza a prepararlo ya no es posible cancelarlo desde la web; comunícate con nosotros.',
        'Si pagaste con tarjeta y corresponde una devolución, la gestionaremos por el mismo medio de pago.',
      ] },
      { titulo: '8. Reclamos', parrafos: [
        `Si algo no salió bien, escríbenos a ${CONTACTO}. También puedes registrar un reclamo o queja en nuestro Libro de Reclamaciones virtual, enlazado al pie de esta página.`,
      ] },
      { titulo: '9. Cambios en estos términos', parrafos: [
        'Podemos actualizar estos términos. La versión vigente es la publicada en esta página, con su fecha de actualización.',
      ] },
    ],
  },
  privacidad: {
    titulo: 'Política de privacidad',
    resumen: 'Cómo tratamos tus datos personales, conforme a la Ley N.º 29733, Ley de Protección de Datos Personales.',
    secciones: [
      { titulo: '1. Responsable', parrafos: [
        `D’licias Fast Food, Calle Paula Quiroz 299, Santa Luzmila, Comas, Lima. Contacto: ${CONTACTO}.`,
      ] },
      { titulo: '2. Datos que recopilamos', parrafos: [
        'Nombre y apellidos, tipo y número de documento, correo, teléfono, direcciones de entrega con su ubicación en el mapa, RUC y razón social cuando pides factura, y el detalle de tus pedidos.',
        'No guardamos los datos de tu tarjeta: los procesa directamente Niubiz.',
      ] },
      { titulo: '3. Para qué los usamos', parrafos: [
        'Para crear tu cuenta, preparar y entregar tus pedidos, emitir tus comprobantes electrónicos, enviarte correos sobre tus pedidos y tu cuenta, y responder tus consultas.',
        'No vendemos tus datos ni los usamos para publicidad de terceros.',
      ] },
      { titulo: '4. Con quién los compartimos', parrafos: [
        'Solo con proveedores que necesitamos para dar el servicio: Niubiz (pagos con tarjeta), Nubefact y SUNAT (comprobantes electrónicos), Resend (envío de correos), proveedores de mapas para ubicar tu dirección, y los servicios de alojamiento de la web y la base de datos.',
        'El asistente PolloBot usa un servicio de inteligencia artificial para responder; no le envíes datos sensibles por el chat.',
      ] },
      { titulo: '5. Cuánto tiempo los guardamos', parrafos: [
        'Mientras tengas tu cuenta activa. Los datos de comprobantes se conservan el tiempo que exige la normativa tributaria.',
      ] },
      { titulo: '6. Tus derechos', parrafos: [
        `Puedes pedir acceder, rectificar, cancelar u oponerte al uso de tus datos (derechos ARCO) escribiendo a ${CONTACTO}. Puedes corregir tus datos y eliminar tu cuenta desde "Mi cuenta".`,
        'Si consideras que no atendimos tu solicitud, puedes acudir a la Autoridad Nacional de Protección de Datos Personales.',
      ] },
      { titulo: '7. Seguridad', parrafos: [
        'Usamos conexiones cifradas (HTTPS), contraseñas protegidas con cifrado y acceso restringido a la información.',
      ] },
      { titulo: '8. Medición del sitio web (Google Analytics)', parrafos: [
        'Usamos Google Analytics 4 con fines estadísticos, para saber cómo se usa el sitio: páginas visitadas, productos vistos y agregados al carrito, compras realizadas, método de pago elegido y tipo de dispositivo. Con esta información mejoramos la carta y el proceso de compra.',
        'Google Analytics guarda cookies en tu navegador. No le enviamos tu nombre, documento, correo, teléfono ni dirección: cada pedido se identifica solo con un código interno.',
        'Puedes bloquear estas cookies desde la configuración de tu navegador o con el complemento de inhabilitación de Google Analytics (tools.google.com/dlpage/gaoptout).',
      ] },
    ],
  },
};

@Component({
  selector: 'app-legal',
  imports: [ClienteNavComponent, ClienteFooterComponent, RouterLink],
  templateUrl: './legal.component.html',
  styleUrls: ['../styles/cliente-portal.css', './legal.component.css'],
})
export class LegalComponent {
  protected readonly tipo: string = inject(ActivatedRoute).snapshot.data['tipo'];
  protected readonly documento = DOCUMENTOS[this.tipo];
  protected readonly libroExterno = environment.libroReclamacionesUrl;
  protected readonly actualizado = '17 de noviembre de 2026';
  protected readonly contacto = CONTACTO;
}
