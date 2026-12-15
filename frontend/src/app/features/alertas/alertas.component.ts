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
const SECCIONES: [Urgencia, string][] = [
  ['urgente', 'Urgente'],
  ['revisar', 'Por revisar'],
  ['listo', 'Avisar al cliente'],
];

/** Título del grupo cuando hay varios avisos del mismo tipo. */
const TITULO_GRUPO: Record<string, (n: number) => string> = {
  ORDEN_ESTANCADA: (n) => `${n} vehículos estancados`,
  ENTREGA_ATRASADA: (n) => `${n} entregas atrasadas`,
  STOCK_BAJO: (n) => `${n} repuestos con poco o sin stock`,
  COBRO_PENDIENTE: (n) => `${n} cobros pendientes`,
  ORDEN_TERMINADA: (n) => `${n} vehículos listos para recoger`,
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
        @for (sec of secciones(); track sec.urgencia) {
          <section [class]="'seccion ' + sec.urgencia">
            <h2>{{ sec.titulo }} <span class="cuenta">{{ sec.total }}</span></h2>
            <ul class="avisos">
              @for (g of sec.grupos; track g.clave) {
                @if (g.items.length === 1) {
                  <ng-container *ngTemplateOutlet="fila; context: { $implicit: g.items[0] }" />
                } @else {
                  <!-- Avisos del mismo tipo juntos: se despliegan al tocar -->
                  <li>
                    <details>
                      <summary class="aviso">
                        <app-icono class="ico" [nombre]="icono[g.tipo] ?? 'alerta'" />
                        <span class="msg">{{ g.titulo }}</span>
                        <svg class="flecha" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
                          <path d="M4 6l4 4 4-4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" />
                        </svg>
                      </summary>
                      <ul class="avisos sublista">
                        @for (a of g.items; track a.id) {
                          <ng-container *ngTemplateOutlet="fila; context: { $implicit: a }" />
                        }
                      </ul>
                    </details>
                  </li>
                }
              }
            </ul>
          </section>
        }

        <ng-template #fila let-a>
        <li class="aviso">
          <app-icono class="ico" [nombre]="icono[a.tipo] ?? 'alerta'" />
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
                <button class="btn btn-sec boton-whatsapp" [disabled]="abriendo() === a.id" (click)="avisarWhatsApp(a)">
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
                <a class="btn btn-sec" [routerLink]="['/ordenes', a.referenciaId]">Abrir orden</a>
              }
              @case ('ORDEN_ESTANCADA') {
                <a class="btn btn-sec" [routerLink]="['/ordenes', a.referenciaId]">Abrir orden</a>
              }
              @case ('COBRO_PENDIENTE') {
                <a class="btn btn-sec" [routerLink]="['/ordenes', a.referenciaId]" fragment="pagos">Cobrar</a>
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
    /* Una sección por urgencia; el color aparece solo en el punto del título. */
    .seccion { margin-bottom: 26px; }
    .seccion h2 { display: flex; align-items: center; gap: 8px; margin: 0 0 8px; font-size: 0.95rem; font-weight: 600; }
    .seccion h2::before { content: ''; width: 8px; height: 8px; border-radius: 50%; background: #f5b301; }
    .seccion.urgente h2::before { background: #dc2626; }
    .seccion.listo h2::before { background: #16a34a; }
    .cuenta { color: var(--texto-suave); font-weight: 400; font-variant-numeric: tabular-nums; }
    .avisos { list-style: none; margin: 0; padding: 0; }
    .seccion > .avisos { border: 1px solid var(--borde); border-radius: var(--radio); background: var(--superficie); overflow: hidden; }
    .avisos > li + li { border-top: 1px solid var(--borde); }
    .aviso { display: flex; align-items: center; gap: 14px; min-height: 58px; padding: 10px 16px; box-sizing: border-box; }
    .ico { flex: none; font-size: 1.2rem; color: var(--texto-suave); }
    .msg { flex: 1; min-width: 0; color: var(--texto); line-height: 1.4; }
    a.msg:hover { text-decoration: underline; text-underline-offset: 3px; }
    summary { cursor: pointer; list-style: none; }
    summary::-webkit-details-marker { display: none; }
    summary:hover { background: var(--superficie-2); }
    summary:focus-visible { outline: 2px solid var(--primario); outline-offset: -2px; }
    .flecha { flex: none; color: var(--texto-suave); transition: transform 0.15s ease; }
    details[open] .flecha { transform: rotate(180deg); }
    /* Los avisos desplegados se alinean con el texto del grupo. */
    .sublista { padding-left: 34px; border-top: 1px solid var(--borde); }
    .sublista .ico { display: none; }
    .acciones-aviso { display: flex; gap: 8px; flex-wrap: wrap; justify-content: flex-end; }
    .acciones-aviso:empty { display: none; }
    .acciones-aviso .btn { min-height: 34px; padding: 0 12px; font-size: 0.85rem; white-space: nowrap; }
    .boton-whatsapp app-icono { color: #16a34a; }
    @media (max-width: 640px) {
      .seccion { margin-bottom: 20px; }
      .seccion h2 { font-size: 0.88rem; }
      .aviso { flex-wrap: wrap; gap: 8px 12px; min-height: 48px; padding: 10px 12px; }
      .ico { font-size: 1.05rem; }
      .msg { flex-basis: 0; font-size: 0.85rem; line-height: 1.35; }
      .acciones-aviso { width: 100%; justify-content: flex-start; padding-left: 29px; gap: 6px; }
      .acciones-aviso .btn { min-height: 32px; padding: 0 11px; font-size: 0.78rem; border-radius: 10px; }
      .sublista { padding-left: 29px; }
      .sublista .acciones-aviso { padding-left: 0; }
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

  /** Los avisos del mismo tipo y urgencia se agrupan. */
  readonly grupos = computed(() => {
    const mapa = new Map<string, { clave: string; tipo: string; urgencia: Urgencia; items: Alerta[]; titulo: string }>();
    for (const a of this.alertas.alertas()) {
      const urgencia = this.urgencia(a);
      const clave = TITULO_GRUPO[a.tipo] ? `${a.tipo}-${urgencia}` : a.id;
      const g = mapa.get(clave) ?? { clave, tipo: a.tipo, urgencia, items: [], titulo: '' };
      g.items.push(a);
      mapa.set(clave, g);
    }
    return [...mapa.values()].map((g) => ({ ...g, titulo: TITULO_GRUPO[g.tipo]?.(g.items.length) ?? '' }));
  });

  /** Grupos repartidos en secciones; las vacías no se muestran. */
  readonly secciones = computed(() =>
    SECCIONES.map(([urgencia, titulo]) => {
      const grupos = this.grupos().filter((g) => g.urgencia === urgencia);
      return { urgencia, titulo, grupos, total: grupos.reduce((n, g) => n + g.items.length, 0) };
    }).filter((s) => s.total),
  );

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
