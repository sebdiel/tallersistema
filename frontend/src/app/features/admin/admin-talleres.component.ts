import { DatePipe } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { AdminApi } from '../../core/api.service';
import { mensajeError } from '../../core/auth.interceptor';
import { ESTADO_SUSCRIPCION, TallerResumen } from '../../core/models';

/** Talleres clientes del sistema (SUPERADMIN). */
@Component({
  selector: 'app-admin-talleres',
  standalone: true,
  imports: [RouterLink, FormsModule, DatePipe],
  template: `
    <div class="pagina">
      <div class="encabezado">
        <h1>Talleres</h1>
        <a class="btn" routerLink="/admin/talleres/nuevo">+ Nuevo taller</a>
      </div>

      <input class="buscador" type="search" placeholder="Buscar por nombre, contacto o correo…" [(ngModel)]="filtro" />

      @if (error()) {
        <div class="alerta alerta-error" style="margin-top: 12px">{{ error() }}</div>
      }

      <ul class="lista" style="margin-top: 12px">
        @for (t of visibles(); track t.id) {
          <li>
            <a class="item" [routerLink]="['/admin/talleres', t.id]">
              <div>
                <div class="item-titulo">{{ t.nombre }}</div>
                <div class="item-sub">{{ t.adminEmail }} @if (t.contactoNombre) { · {{ t.contactoNombre }} }</div>
                <div class="item-sub">
                  {{ t.usuarios }} usuario(s) · {{ t.ot30d }} OT en 30 días ·
                  última actividad: {{ t.ultimaActividad ? (t.ultimaActividad | date: 'dd/MM/yyyy') : 'sin uso' }}
                </div>
              </div>
              <div style="text-align: right">
                <span [class]="'estado-ot ' + info[t.suscripcion.estado].clase">{{ info[t.suscripcion.estado].texto }}</span>
                <div class="item-sub">hasta {{ t.suscripcion.vigenteHasta | date: 'dd/MM/yyyy' }}</div>
              </div>
            </a>
          </li>
        } @empty {
          <li class="vacio">{{ cargando() ? 'Cargando…' : 'No hay talleres.' }}</li>
        }
      </ul>
    </div>
  `,
  styles: `
    @media (max-width: 640px) {
      :host .encabezado { margin-bottom: 8px !important; }
      :host .encabezado h1 { font-size: 1.05rem !important; }
      :host .encabezado .btn { height: 32px !important; min-height: 32px !important; padding: 0 12px !important; font-size: 0.78rem !important; }
      :host .buscador { min-height: 36px !important; font-size: 0.85rem; }
      :host .lista { gap: 6px !important; margin-top: 8px !important; }
      :host .lista .item { padding: 8px 10px !important; gap: 8px; align-items: flex-start; }
      :host .lista .item > div:first-child { min-width: 0; }
      :host .item-titulo { font-size: 0.84rem !important; }
      :host .item-sub { font-size: 0.68rem !important; line-height: 1.35; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      :host .estado-ot { font-size: 0.6rem !important; padding: 2px 7px !important; white-space: nowrap; }
    }
  `,
})
export class AdminTalleresComponent implements OnInit {
  private readonly api = inject(AdminApi);
  readonly info = ESTADO_SUSCRIPCION;
  readonly talleres = signal<TallerResumen[]>([]);
  readonly cargando = signal(true);
  readonly error = signal<string | null>(null);
  readonly filtroTexto = signal('');

  get filtro() {
    return this.filtroTexto();
  }
  set filtro(v: string) {
    this.filtroTexto.set(v);
  }

  readonly visibles = computed(() => {
    const q = this.filtroTexto().trim().toLowerCase();
    return this.talleres().filter(
      (t) =>
        !q ||
        t.nombre.toLowerCase().includes(q) ||
        (t.contactoNombre ?? '').toLowerCase().includes(q) ||
        (t.adminEmail ?? '').toLowerCase().includes(q),
    );
  });

  async ngOnInit() {
    try {
      this.talleres.set(await firstValueFrom(this.api.talleres()));
    } catch (err) {
      this.error.set(mensajeError(err));
    } finally {
      this.cargando.set(false);
    }
  }
}
