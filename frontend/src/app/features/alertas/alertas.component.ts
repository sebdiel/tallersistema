import { NgTemplateOutlet } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AlertasService } from '../../core/alertas.service';
import { ConexionService } from '../../core/conexion.service';
import { Alerta } from '../../core/models';
import { AuthService } from '../../core/auth.service';
import { DatosService } from '../../core/datos.service';
import { mensajeError } from '../../core/auth.interceptor';
import { enlaceWhatsAppListo } from '../../core/whatsapp';
import { IconoComponent } from '../../layout/icono.component';

const ICONO: Partial<Record<string, string>> = {
  STOCK_BAJO: 'inventario',
  ORDEN_TERMINADA: 'ok',
  SUSCRIPCION: 'comprobante',
  ENTREGA_ATRASADA: 'alerta',
  ENTREGA_MANANA: 'entregado',
  ORDEN_ESTANCADA: 'diagnostico',
  COBRO_PENDIENTE: 'comprobante',
};

type Urgencia = 'urgente' | 'revisar' | 'listo';
const ORDEN_URGENCIA: Record<Urgencia, number> = { urgente: 0, revisar: 1, listo: 2 };

/** Título del grupo cuando hay varios avisos del mismo tipo. */
const TITULO_GRUPO: Record<string, (n: number) => string> = {
  ORDEN_ESTANCADA: (n) => `${n} vehículos estancados`,
  ENTREGA_ATRASADA: (n) => `${n} entregas atrasadas`,
  STOCK_BAJO: (n) => `${n} repuestos con poco o sin stock`,
  COBRO_PENDIENTE: (n) => `${n} cobros pendientes`,
  ORDEN_TERMINADA: (n) => `${n} vehículos listos para avisar al cliente`,
};

@Component({
  selector: 'app-alertas',
  standalone: true,
  imports: [IconoComponent, RouterLink, NgTemplateOutlet],
  template: `
    <div class="pagina">
      <div class="encabezado">
        <h1>Notificaciones</h1>
      </div>

      @if (error()) {
        <div class="alerta alerta-error">{{ error() }}</div>
      }
      @if (alertas.alertas().length) {
        <!-- Resumen por urgencia -->
        <div class="resumen-urgencia">
          @if (conteo().urgente) { <span class="chip urgente">{{ conteo().urgente }} urgente(s)</span> }
          @if (conteo().revisar) { <span class="chip revisar">{{ conteo().revisar }} por revisar</span> }
          @if (conteo().listo) { <span class="chip listo">{{ conteo().listo }} listo(s) para avisar</span> }
        </div>
        <ul class="lista">
          @for (g of grupos(); track g.clave) {
            @if (g.items.length === 1) {
              <ng-container *ngTemplateOutlet="fila; context: { $implicit: g.items[0] }" />
            } @else {
              <!-- Avisos del mismo tipo juntos: se despliegan al tocar -->
              <li class="grupo" [class]="'grupo ' + g.urgencia">
                <details>
                  <summary class="item alerta-item" [class]="'item alerta-item ' + g.urgencia">
                    <span class="ico"><app-icono [nombre]="icono[g.tipo] ?? 'alerta'" /></span>
                    <span class="msg"><strong>{{ g.titulo }}</strong></span>
                    <span class="flecha" aria-hidden="true">▾</span>
                  </summary>
                  <ul class="lista sublista">
                    @for (a of g.items; track a.id) {
                      <ng-container *ngTemplateOutlet="fila; context: { $implicit: a }" />
                    }
                  </ul>
                </details>
              </li>
            }
          }
        </ul>

        <ng-template #fila let-a>
        <li class="item alerta-item" [class]="'item alerta-item ' + urgencia(a)">
          <span class="ico"><app-icono [nombre]="icono[a.tipo] ?? 'alerta'" /></span>
          @if (a.tipo === 'SUSCRIPCION') {
            <span class="msg">{{ a.mensaje }}</span>
          } @else {
            <a class="msg" [routerLink]="enlace(a)">
              {{ a.mensaje }}
            </a>
          }
          <!-- Acción directa según el tipo de aviso -->
          <div class="acciones-aviso">
            @switch (a.tipo) {
              @case ('ORDEN_TERMINADA') {
                <button class="btn boton-whatsapp" [disabled]="abriendo() === a.id" (click)="avisarWhatsApp(a)">
                  <app-icono nombre="mensaje" /> WhatsApp
                </button>
                <button class="btn btn-sec" (click)="alertas.resolver(a)">Ya avisé</button>
              }
              @case ('STOCK_BAJO') {
                @if (auth.tieneRol('ADMIN')) {
                  <a class="btn btn-sec" [routerLink]="['/inventario', a.referenciaId]" fragment="entrada">Registrar entrada</a>
                }
              }
              @case ('ENTREGA_ATRASADA') {
                <a class="btn btn-sec" [routerLink]="['/ordenes', a.referenciaId]" fragment="entrega">Cambiar fecha</a>
                <a class="btn" [routerLink]="['/ordenes', a.referenciaId]">Abrir orden</a>
              }
              @case ('ORDEN_ESTANCADA') {
                <a class="btn btn-sec" [routerLink]="['/ordenes', a.referenciaId]">Abrir orden</a>
              }
              @case ('COBRO_PENDIENTE') {
                <a class="btn" [routerLink]="['/ordenes', a.referenciaId]" fragment="pagos">Cobrar</a>
              }
              @case ('ENTREGA_MANANA') {
                <a class="btn btn-sec" routerLink="/">Ver calendario</a>
              }
            }
          </div>
        </li>
        </ng-template>
      } @else if (!conexion.enLinea()) {
        <p class="item-sub">Las notificaciones se muestran cuando hay conexión.</p>
      } @else {
        <div class="card vacio"><app-icono nombre="ok" /> No hay notificaciones pendientes.</div>
      }
    </div>
  `,
  styles: `
    .alerta-item {
      display: flex;
      align-items: center;
      gap: 12px;
    }
    .ico {
      font-size: 1.4rem;
      display: inline-flex;
    }
    /* Colores por urgencia: borde izquierdo + ícono */
    .alerta-item.urgente { border-left: 4px solid #dc2626; }
    .alerta-item.urgente .ico { color: #dc2626; }
    .alerta-item.revisar { border-left: 4px solid #f5b301; }
    .alerta-item.revisar .ico { color: #d99a00; }
    .alerta-item.listo { border-left: 4px solid #16a34a; }
    .alerta-item.listo .ico { color: #16a34a; }
    .resumen-urgencia { display: flex; gap: 8px; flex-wrap: wrap; margin-bottom: 12px; }
    .chip { padding: 4px 10px; border-radius: 999px; font-size: 0.85rem; font-weight: 600; }
    .chip.urgente { background: #fee2e2; color: #b91c1c; }
    .chip.revisar { background: #fef3c7; color: #92400e; }
    .chip.listo { background: #dcfce7; color: #166534; }
    .grupo { list-style: none; }
    .grupo summary { cursor: pointer; list-style: none; }
    .grupo summary::-webkit-details-marker { display: none; }
    .grupo .flecha { transition: transform 0.15s ease; color: var(--texto-suave); }
    .grupo details[open] .flecha { transform: rotate(180deg); }
    .sublista { margin: 6px 0 0 16px; }
    .msg {
      flex: 1;
      color: var(--texto);
    }
    .acciones-aviso {
      display: flex;
      gap: 8px;
      flex-wrap: wrap;
      justify-content: flex-end;
    }
    .acciones-aviso .btn {
      min-height: 34px;
      padding: 0 12px;
      white-space: nowrap;
    }
    .boton-whatsapp {
      background: #25d366;
      color: #fff;
      border-color: #25d366;
    }
    @media (max-width: 640px) {
      .alerta-item { flex-wrap: wrap; gap: 8px; padding: 8px 10px; }
      .ico { font-size: 1.05rem; }
      .msg { font-size: 0.82rem; line-height: 1.3; }
      .acciones-aviso { width: 100%; justify-content: flex-start; padding-left: 26px; gap: 6px; }
      .acciones-aviso .btn { min-height: 30px; padding: 0 10px; font-size: 0.75rem; border-radius: 10px; }
      .resumen-urgencia { gap: 6px; margin-bottom: 8px; }
      .chip { padding: 2px 8px; font-size: 0.72rem; }
      .grupo summary { padding: 8px 10px; }
      .sublista { margin-left: 8px; }
    }
    .vacio {
      color: var(--texto-suave);
    }
  `,
})
export class AlertasComponent implements OnInit {
  readonly alertas = inject(AlertasService);
  readonly conexion = inject(ConexionService);
  readonly icono = ICONO;
  readonly auth = inject(AuthService);
  private readonly datos = inject(DatosService);
  readonly abriendo = signal<string | null>(null);
  readonly error = signal<string | null>(null);

  /** Abre WhatsApp con el mensaje de "vehículo listo" de esa orden. */
  async avisarWhatsApp(a: Alerta) {
    this.error.set(null);
    // Se abre la pestaña de inmediato para que el navegador no la bloquee.
    const ventana = window.open('', '_blank');
    this.abriendo.set(a.id);
    try {
      const orden = await this.datos.obtenerOrden(a.referenciaId);
      const enlace = enlaceWhatsAppListo(orden, this.auth.usuario()?.taller?.nombre);
      if (!enlace) {
        ventana?.close();
        this.error.set('El cliente no tiene un teléfono válido. Corríjalo en Clientes para avisar por WhatsApp.');
        return;
      }
      if (ventana) ventana.location.href = enlace;
      else window.location.href = enlace;
    } catch (err) {
      ventana?.close();
      this.error.set(mensajeError(err));
    } finally {
      this.abriendo.set(null);
    }
  }

  /** Rojo: urgente · Amarillo: por revisar · Verde: listo para avisar. */
  urgencia(a: Alerta): Urgencia {
    switch (a.tipo) {
      case 'ENTREGA_ATRASADA':
      case 'SUSCRIPCION':
        return 'urgente';
      case 'STOCK_BAJO':
        return a.mensaje.startsWith('Sin stock') ? 'urgente' : 'revisar';
      case 'ORDEN_TERMINADA':
        return 'listo';
      default:
        return 'revisar';
    }
  }

  readonly conteo = computed(() => {
    const c = { urgente: 0, revisar: 0, listo: 0 };
    for (const a of this.alertas.alertas()) c[this.urgencia(a)]++;
    return c;
  });

  /** Avisos ordenados por urgencia; los del mismo tipo y urgencia se agrupan. */
  readonly grupos = computed(() => {
    const mapa = new Map<string, { clave: string; tipo: string; urgencia: Urgencia; items: Alerta[]; titulo: string }>();
    for (const a of this.alertas.alertas()) {
      const urgencia = this.urgencia(a);
      const clave = TITULO_GRUPO[a.tipo] ? `${a.tipo}-${urgencia}` : a.id;
      const g = mapa.get(clave) ?? { clave, tipo: a.tipo, urgencia, items: [], titulo: '' };
      g.items.push(a);
      mapa.set(clave, g);
    }
    return [...mapa.values()]
      .map((g) => ({ ...g, titulo: TITULO_GRUPO[g.tipo]?.(g.items.length) ?? '' }))
      .sort((x, y) => ORDEN_URGENCIA[x.urgencia] - ORDEN_URGENCIA[y.urgencia]);
  });

  /** A dónde lleva cada aviso al tocarlo. */
  enlace(a: Alerta): unknown[] {
    if (a.tipo === 'STOCK_BAJO') return ['/inventario', a.referenciaId];
    if (a.tipo === 'ENTREGA_MANANA') return ['/'];
    return ['/ordenes', a.referenciaId];
  }

  ngOnInit() {
    this.alertas.cargar();
  }
}
