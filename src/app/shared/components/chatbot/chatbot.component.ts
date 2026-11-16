import { afterNextRender, ChangeDetectorRef, Component, ElementRef, inject, Injector, viewChild } from '@angular/core';
import { NgClass } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { environment } from 'src/environments/environment';

const MENSAJES_DE_CONTEXTO = 8;

interface Mensaje {
  emisor: 'bot' | 'user';
  texto: string;
}

@Component({
  selector: 'app-chatbot',
  standalone: true,
  imports: [NgClass, FormsModule],
  templateUrl: './chatbot.component.html',
  styleUrls: ['./chatbot.component.css']
})
export class ChatbotComponent {
  private readonly http = inject(HttpClient);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly injector = inject(Injector);
  private readonly launcher = viewChild<ElementRef<HTMLButtonElement>>('launcher');
  private readonly chatInput = viewChild<ElementRef<HTMLInputElement>>('chatInput');
  private readonly chatBody = viewChild<ElementRef<HTMLElement>>('chatBody');

  mostrarChat = false;
  mensajeUsuario = '';
  cargando = false;

  readonly mensajes: Mensaje[] = [
    { emisor: 'bot', texto: '¡Hola! Soy PolloBot. Puedo ayudarte con la carta, tus pedidos o el horario de atención.' }
  ];

  readonly consultas = [
    { label: 'Ver la carta', icon: 'bi-journal-text', question: '¿Qué productos tienen en la carta?' },
    { label: 'Mis pedidos', icon: 'bi-bag', question: '¿Cuál es el estado de mis pedidos?' },
    { label: 'Horario y ubicación', icon: 'bi-geo-alt', question: '¿Cuál es el horario de atención y dónde queda el local?' },
  ];

  toggleChat() {
    this.mostrarChat = !this.mostrarChat;
    afterNextRender(() => {
      if (this.mostrarChat) {
        this.chatInput()?.nativeElement.focus({ preventScroll: true });
        this.scrollAlFondo();
      } else {
        this.launcher()?.nativeElement.focus();
      }
    }, { injector: this.injector });
  }

  enviarMensaje(mensaje = this.mensajeUsuario) {
    const texto = mensaje.trim();
    if (!texto || this.cargando) return;

    // Últimos mensajes de la conversación (sin el saludo inicial) para que PolloBot tenga contexto.
    const historial = this.mensajes
      .slice(1)
      .slice(-MENSAJES_DE_CONTEXTO)
      .map(m => ({ rol: m.emisor === 'user' ? 'user' : 'assistant', texto: m.texto }));

    this.mensajes.push({ emisor: 'user', texto });
    this.mensajeUsuario = '';
    this.cargando = true;
    this.actualizarConversacion();

    // El backend identifica al cliente por su token de sesión, no por un id enviado aquí.
    this.http.post<{ respuesta: string }>(environment.apiUrl + '/chat/enviar', { mensaje: texto, historial })
      .subscribe({
        next: (resultado) => {
          const respuesta = resultado?.respuesta?.trim();
          this.recibirRespuesta(respuesta && !/^error:/i.test(respuesta)
            ? respuesta
            : 'PolloBot no está disponible en este momento. Intenta de nuevo más tarde.');
        },
        error: () => this.recibirRespuesta('No pude conectarme. Intenta enviar tu consulta de nuevo.'),
      });
  }

  /**
   * Convierte el Markdown básico de las respuestas (negrita, cursiva y listas) en HTML.
   * Primero escapa todo el texto, así ningún HTML que venga en la respuesta se interpreta.
   */
  formatear(texto: string): string {
    const escapado = texto
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
    return escapado
      .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
      .replace(/__(.+?)__/g, '<strong>$1</strong>')
      .replace(/(^|[^*])\*(?!\s)([^*\n]+?)\*(?!\*)/g, '$1<em>$2</em>')
      .replace(/^\s*[-*•]\s+/gm, '• ')
      .replace(/^#{1,6}\s+(.+)$/gm, '<strong>$1</strong>');
  }

  private recibirRespuesta(texto: string) {
    this.cargando = false;
    this.mensajes.push({ emisor: 'bot', texto });
    this.actualizarConversacion();
  }

  private actualizarConversacion() {
    this.cdr.markForCheck();
    afterNextRender(() => this.scrollAlFondo(), { injector: this.injector });
  }

  private scrollAlFondo() {
    const body = this.chatBody()?.nativeElement;
    if (body) body.scrollTop = body.scrollHeight;
  }
}
