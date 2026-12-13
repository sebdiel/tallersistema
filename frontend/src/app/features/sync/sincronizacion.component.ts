import { DatePipe } from '@angular/common';
import { Component, OnInit, effect, inject, signal } from '@angular/core';
import { ConexionService } from '../../core/conexion.service';
import { Conflicto, OperacionPendiente } from '../../core/db';
import { SyncService } from '../../core/sync.service';
import { IconoComponent } from '../../layout/icono.component';

/** HU-16: estado de la sincronización offline. */
@Component({
  selector: 'app-sincronizacion',
  standalone: true,
  imports: [IconoComponent, DatePipe],
  template: `
    <div class="pagina">
      <div class="encabezado">
        <h1>Sincronización</h1>
        <button class="btn" [disabled]="!conexion.enLinea() || sync.sincronizando()" (click)="sincronizar()">
          {{ sync.sincronizando() ? 'Sincronizando…' : 'Sincronizar ahora' }}
        </button>
      </div>

      <!-- Estado de la conexión y de la sincronización -->
      <section class="card estado" [class.offline]="!conexion.enLinea()">
        <div class="estado-cab">
          <span class="senal" aria-hidden="true">
            @if (conexion.enLinea()) {
              <svg viewBox="0 0 24 24" width="22" height="22"><path d="M2 8.5a15 15 0 0 1 20 0M5 12a10 10 0 0 1 14 0M8.5 15.5a5 5 0 0 1 7 0" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><circle cx="12" cy="19" r="1.4" fill="currentColor"/></svg>
            } @else {
              <svg viewBox="0 0 24 24" width="22" height="22"><path d="M2 8.5a15 15 0 0 1 6-3.4M22 8.5a15 15 0 0 0-8.5-4M5 12a10 10 0 0 1 4-2.3M19 12a10 10 0 0 0-3-2M8.5 15.5a5 5 0 0 1 7 0M3 3l18 18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><circle cx="12" cy="19" r="1.4" fill="currentColor"/></svg>
            }
          </span>
          <div>
            <strong>{{ conexion.enLinea() ? 'Conectado al servidor' : 'Sin conexión' }}</strong>
            <div class="item-sub">
              {{ conexion.enLinea()
                ? (sync.pendientes() ? 'Hay cambios por enviar.' : 'Todo está al día.')
                : 'Los cambios se guardan en este dispositivo y se envían al volver la conexión.' }}
            </div>
          </div>
        </div>
        <div class="estado-datos">
          <div>
            <span class="dato-titulo">Última sincronización</span>
            <span class="dato-valor">{{ hace(sync.ultimaSync()) }}</span>
            @if (sync.ultimaSync()) {
              <span class="item-sub">{{ sync.ultimaSync() | date: 'dd/MM/yyyy HH:mm' }}</span>
            }
          </div>
          <div>
            <span class="dato-titulo">Pendientes de enviar</span>
            <span class="dato-valor" [class.hay]="sync.pendientes() > 0">{{ sync.pendientes() }}</span>
            <span class="item-sub">{{ sync.pendientes() === 1 ? 'cambio' : 'cambios' }}</span>
          </div>
        </div>
      </section>

      @if (conflictos().length) {
        <section class="card">
          <h2><app-icono nombre="alerta" /> Operaciones rechazadas por el servidor</h2>
          <p class="item-sub">
            Se hicieron sin conexión, pero al sincronizar no cumplían una regla (por ejemplo, otro
            usuario ya había usado el último repuesto). Revise la orden y vuelva a registrarlo si corresponde.
          </p>
          <ul class="lista">
            @for (c of conflictos(); track c.id) {
              <li class="item" style="box-shadow: none; border: 1px solid #fecaca">
                <div>
                  <div class="item-titulo">{{ c.descripcion }}</div>
                  <div class="item-sub" style="color: var(--peligro)">{{ c.error }}</div>
                  <div class="item-sub">Hecho el {{ c.creadaEn | date: 'dd/MM HH:mm' }}</div>
                </div>
                <button class="btn btn-sec" (click)="descartar(c)">Entendido</button>
              </li>
            }
          </ul>
        </section>
      }

      <section class="card">
        <h2>Cola de operaciones</h2>
        <ul class="lista">
          @for (op of pendientes(); track op.id) {
            <li class="item" style="box-shadow: none; border: 1px solid var(--borde)">
              <div>
                <div class="item-titulo">{{ op.descripcion }}</div>
                <div class="item-sub">{{ op.creadaEn | date: 'dd/MM HH:mm:ss' }}</div>
              </div>
              <span class="pendiente-sync">pendiente</span>
            </li>
          } @empty {
            <li class="vacio">
              @if (conflictos().length) {
                No hay operaciones pendientes de enviar. Revise los conflictos indicados arriba.
              } @else {
                ✔ Todo está sincronizado.
              }
            </li>
          }
        </ul>
      </section>
    </div>
  `,
  styles: `
    .estado { display: grid; gap: 14px; }
    .estado-cab { display: flex; align-items: center; gap: 12px; }
    .senal { display: grid; place-items: center; width: 42px; height: 42px; flex-shrink: 0; border-radius: 12px;
      background: #dcfce7; color: #15803d; }
    .estado.offline .senal { background: #fef3c7; color: #b45309; }
    .estado-datos { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
    .estado-datos > div { display: flex; flex-direction: column; gap: 2px; padding: 10px 12px;
      border: 1px solid var(--borde); border-radius: 12px; background: var(--fondo); }
    .dato-titulo { font-size: 0.72rem; color: var(--texto-suave); }
    .dato-valor { font-size: 1.05rem; font-weight: 700; }
    .dato-valor.hay { color: #b45309; }
  `,
})
export class SincronizacionComponent implements OnInit {
  readonly sync = inject(SyncService);
  readonly conexion = inject(ConexionService);

  readonly pendientes = signal<OperacionPendiente[]>([]);

  /** "hace 3 min", "hace 2 h", "ayer"… */
  hace(fecha: Date | number | string | null | undefined): string {
    if (!fecha) return 'Nunca';
    const min = Math.floor((Date.now() - new Date(fecha).getTime()) / 60000);
    if (min < 1) return 'Hace un momento';
    if (min < 60) return `Hace ${min} min`;
    const h = Math.floor(min / 60);
    if (h < 24) return `Hace ${h} h`;
    const d = Math.floor(h / 24);
    return d === 1 ? 'Ayer' : `Hace ${d} días`;
  }
  readonly conflictos = signal<Conflicto[]>([]);

  constructor() {
    effect(
      () => {
        this.sync.pendientes();
        this.sync.conflictos();
        this.cargar();
      },
      { allowSignalWrites: true },
    );
  }

  ngOnInit() {
    this.cargar();
  }

  async cargar() {
    this.pendientes.set(await this.sync.listarPendientes());
    this.conflictos.set(await this.sync.listarConflictos());
  }

  async sincronizar() {
    await this.sync.sincronizar({ snapshot: true });
  }

  async descartar(c: Conflicto) {
    await this.sync.descartarConflicto(c.id);
  }
}
