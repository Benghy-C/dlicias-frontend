import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { Component, provideZonelessChangeDetection } from '@angular/core';
import { provideRouter } from '@angular/router';
import { EMPTY } from 'rxjs';
import { PedidoRealtimeService } from '../core/realtime/pedido-realtime.service';

@Component({ template: '' })
class TestPageComponent {}

export function componentTestProviders() {
  return [
    provideZonelessChangeDetection(),
    provideRouter([{ path: '**', component: TestPageComponent }]),
    provideHttpClient(),
    provideHttpClientTesting(),
    { provide: PedidoRealtimeService, useValue: { escuchar: () => EMPTY } }
  ];
}
