import { DecimalPipe } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ServiciosApi, TallerApi } from '../../core/api.service';
import { mensajeError } from '../../core/auth.interceptor';
import { Servicio } from '../../core/models';
import { AuthService } from '../../core/auth.service';
import { PwaService } from '../../core/pwa.service';
import { SyncService } from '../../core/sync.service';
import { TemaService } from '../../core/tema.service';
import { IconoComponent } from '../../layout/icono.component';

/** Configuración: apariencia y sesión para todos; datos del taller solo para el administrador. */
@Component({
  selector: 'app-configuracion',
  standalone: true,
  imports: [IconoComponent, FormsModule, RouterLink, DecimalPipe],
  template: `
    <div class="pagina">
      <div class="encabezado">
        <h1>Configuración</h1>
        @if (esAdmin) {
          <a class="btn btn-sec" routerLink="/usuarios"><app-icono nombre="personal" /> Personal del taller</a>
        }
      </div>

      <section class="card ajustes">
        <h2>Apariencia y sesión</h2>
        <div class="fila-opcion">
          <span class="ajuste-icono"><app-icono [nombre]="temas.tema() === 'claro' ? 'sol' : 'luna'" /></span>
          <div class="ajuste-texto">
            <strong>Tema</strong>
            <p class="item-sub">Colores de la aplicación</p>
          </div>
          <div class="selector-tema" role="group" aria-label="Tema">
            <button type="button" [class.activo]="temas.tema() === 'claro'" [attr.aria-pressed]="temas.tema() === 'claro'"
              (click)="temas.tema() !== 'claro' && temas.cambiar()">Claro</button>
            <button type="button" [class.activo]="temas.tema() !== 'claro'" [attr.aria-pressed]="temas.tema() !== 'claro'"
              (click)="temas.tema() === 'claro' && temas.cambiar()">Oscuro</button>
          </div>
        </div>
        @if (esAdmin) {
          <div class="fila-opcion">
            <img class="ajuste-logo" src="icons/icon-144x144.png" alt="" width="38" height="38" />
            <div class="ajuste-texto">
              <strong>MotoraApp</strong>
              <p class="item-sub">
                @if (pwa.instalada()) {
                  MotoraApp ya está instalada en este dispositivo.
                } @else if (pwa.puedeInstalarDirecto()) {
                  Lista para instalar como aplicación en tu dispositivo.
                } @else {
                  Instala MotoraApp en tu computadora, tablet o celular para acceso rápido y uso sin conexión.
                }
              </p>
            </div>
            @if (pwa.instalada()) {
              <span class="etiqueta etiqueta-ok">Instalada</span>
            } @else {
              <button type="button" class="btn btn-sec" [disabled]="pwa.instalando()" (click)="instalarApp()">
                {{ pwa.instalando() ? 'Instalando…' : 'Instalar' }}
              </button>
            }
          </div>
          @if (guiaPwa()) {
            <div class="alerta alerta-info" style="margin-top: 8px; margin-bottom: 4px" role="status">
              {{ guiaPwa() }}
            </div>
          }
        }
        <div class="fila-opcion">
          <span class="ajuste-icono"><app-icono nombre="salir" /></span>
          <div class="ajuste-texto">
            <strong>Cerrar sesión</strong>
            <p class="item-sub">{{ auth.usuario()?.nombre }} · {{ auth.usuario()?.email }}</p>
          </div>
          <button type="button" class="btn btn-sec btn-salir" (click)="salir()">Salir</button>
        </div>
      </section>

      @if (error()) {
        <div class="alerta alerta-error">{{ error() }}</div>
      }
      @if (aviso()) {
        <div class="alerta alerta-info">{{ aviso() }}</div>
      }

      @if (esAdmin) {
      <section class="card">
        <h2>Datos del taller</h2>
        <p class="item-sub" style="margin-top: 0">Aparecen en los comprobantes y presupuestos.</p>
        <div class="grid-2">
          <div class="campo">
            <label class="req" for="tn">Nombre</label>
            <input id="tn" [(ngModel)]="taller.nombre" />
          </div>
          <div class="campo">
            <label for="tt">Teléfono</label>
            <input id="tt" type="tel" [(ngModel)]="taller.telefono" />
          </div>
        </div>
        <div class="campo" style="margin-top: 12px">
          <label for="td">Dirección</label>
          <input id="td" [(ngModel)]="taller.direccion" />
        </div>
        <div class="acciones">
          <button class="btn" [disabled]="procesando() || taller.nombre.trim().length < 3" (click)="guardarTaller()">Guardar datos</button>
        </div>
      </section>

      <section class="card">
        <h2>Catálogo de servicios</h2>
        <p class="item-sub" style="margin-top: 0">
          Precios del trabajo del mecánico, sin incluir repuestos. Al cargar un servicio en una orden se usa este precio,
          así los presupuestos no dependen de la memoria de cada mecánico.
        </p>

        <table class="tabla">
          <thead>
            <tr>
              <th>Servicio</th>
              <th class="num">Precio (Bs)</th>
              <th class="num">Horas est.</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            @for (s of servicios(); track s.id) {
              <tr [style.opacity]="s.activo ? 1 : 0.5">
                @if (editando() === s.id) {
                  <td><input class="mini" [(ngModel)]="form.nombre" /></td>
                  <td class="num"><input class="mini num" type="number" min="0" [(ngModel)]="form.precio" /></td>
                  <td class="num"><input class="mini num" type="number" min="0" step="0.5" [(ngModel)]="form.horasEstimadas" /></td>
                  <td class="num">
                    <button class="btn" (click)="guardarServicio(s)">✔</button>
                    <button class="btn btn-sec" (click)="editando.set(null)">✕</button>
                  </td>
                } @else {
                  <td>{{ s.nombre }}</td>
                  <td class="num">{{ s.precio | number: '1.2-2' }}</td>
                  <td class="num">{{ s.horasEstimadas ?? '—' }}</td>
                  <td class="num">
                    <button class="btn btn-sec" (click)="editar(s)">Editar</button>
                    <button class="btn btn-sec" (click)="alternar(s)">{{ s.activo ? 'Desactivar' : 'Activar' }}</button>
                  </td>
                }
              </tr>
            } @empty {
              <tr><td colspan="4" class="vacio">Aún no hay servicios. Agregue los más comunes del taller.</td></tr>
            }
          </tbody>
        </table>

        <div class="grid-2" style="margin-top: 16px">
          <div class="campo">
            <label for="sn">Nuevo servicio</label>
            <input id="sn" [(ngModel)]="nuevo.nombre" placeholder="Cambio de aceite y filtro" />
          </div>
          <div class="campo">
            <label for="sp">Precio (Bs)</label>
            <input id="sp" type="number" min="0" inputmode="decimal" [(ngModel)]="nuevo.precio" />
          </div>
          <div class="campo">
            <label for="sh">Horas estimadas</label>
            <input id="sh" type="number" min="0" step="0.5" inputmode="decimal" [(ngModel)]="nuevo.horasEstimadas" />
          </div>
          <div class="campo" style="justify-content: flex-end">
            <button class="btn" [disabled]="procesando() || nuevo.nombre.trim().length < 3 || nuevo.precio == null" (click)="crearServicio()">
              + Agregar al catálogo
            </button>
          </div>
        </div>
      </section>

      <section class="card">
        <h2>Reparaciones frecuentes para agregar</h2>
        <p class="item-sub" style="margin-top: 0">Sugerencias basadas en servicios personalizados repetidos en órdenes anteriores. Revise el precio promedio antes de añadirlas al catálogo.</p>
        <input class="buscador" [(ngModel)]="filtroFrecuentes" placeholder="Filtrar reparaciones frecuentes…" />
        <table class="tabla">
          <thead><tr><th>Reparación</th><th>Veces</th><th>Precio sugerido (Bs)</th><th></th></tr></thead>
          <tbody>
            @for (s of frecuentesFiltrados(); track s.nombre) {
              <tr>
                <td>{{ s.nombre }}</td>
                <td>{{ s.frecuencia }}</td>
                <td><input class="mini num" type="number" min="0" step="0.01" [(ngModel)]="s.precioSugerido" /></td>
                <td class="num"><button class="btn" [disabled]="procesando()" (click)="agregarFrecuente(s)">Agregar al catálogo</button></td>
              </tr>
            } @empty {
              <tr><td colspan="4" class="vacio">No hay reparaciones frecuentes pendientes de agregar.</td></tr>
            }
          </tbody>
        </table>
      </section>
      }
    </div>
  `,
  styles: `
    @media (max-width: 640px) {
      .card { padding: 10px 12px !important; margin-bottom: 10px !important; }
      .card h2 { font-size: 0.9rem !important; margin-bottom: 4px !important; }
      .fila-opcion { padding: 7px 0 !important; gap: 8px !important; }
      .fila-opcion strong, .fila-opcion h3 { font-size: 0.85rem !important; }
      .fila-opcion .item-sub, .card > .item-sub, .card p.item-sub { font-size: 0.7rem !important; line-height: 1.25; margin: 2px 0 !important; }
      .fila-opcion .btn { height: 32px !important; min-height: 32px !important; padding: 0 10px !important; font-size: 0.75rem !important; white-space: nowrap; flex-shrink: 0; }
      .campo { margin-bottom: 6px !important; margin-top: 0 !important; }
      .campo label { font-size: 0.72rem !important; margin-bottom: 2px !important; }
      .campo input, .campo select, input.buscador { height: 34px !important; min-height: 34px !important; padding: 0 8px !important; font-size: 0.85rem !important; }
      .grid-2 { grid-template-columns: 1fr 1fr !important; gap: 6px 8px !important; }
      .acciones .btn { height: 34px !important; min-height: 34px !important; font-size: 0.8rem !important; }
      .tabla { font-size: 0.75rem !important; }
      .tabla th { font-size: 0.55rem !important; padding: 4px 3px !important; }
      .tabla td { padding: 4px 3px !important; }
      .tabla .btn, .tabla button { height: 26px !important; min-height: 26px !important; padding: 0 7px !important; font-size: 0.68rem !important; font-family: var(--sans, inherit) !important; margin: 1px 0 !important; }
      .tabla td:last-child { white-space: nowrap; }
      .encabezado .btn { height: 32px !important; min-height: 32px !important; padding: 0 10px !important; font-size: 0.75rem !important; }
      .mini { height: 28px !important; min-height: 28px !important; padding: 0 8px !important; font-size: 0.7rem !important; }
    }
    .fila-opcion {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      padding: 10px 0;
      border-top: 1px solid var(--borde);
    }
    .fila-opcion:first-of-type {
      border-top: none;
    }
    .fila-opcion p {
      margin: 2px 0 0;
    }
    .ajustes .fila-opcion { gap: 14px; padding: 12px 0; }
    .ajuste-icono {
      flex: 0 0 38px; height: 38px; display: inline-flex; align-items: center; justify-content: center;
      border: 1px solid var(--borde); border-radius: 10px; background: var(--fondo); color: var(--texto-medio); font-size: 1.1rem;
    }
    .ajuste-logo { flex: 0 0 38px; width: 38px; height: 38px; box-sizing: border-box; object-fit: contain; border: 1px solid var(--borde); border-radius: 10px; }
    .ajuste-texto { flex: 1; min-width: 0; }
    .ajuste-texto strong { font-weight: 600; }
    .ajuste-texto p { overflow-wrap: anywhere; }
    .ajustes .btn { min-height: 38px; height: 38px; padding: 0 16px; font-size: 0.85rem; border-radius: 10px; flex-shrink: 0; }
    .ajustes .btn-salir { color: var(--peligro); }
    .ajustes .btn-salir:hover { border-color: var(--peligro); color: var(--peligro); }
    .selector-tema {
      display: inline-flex; flex-shrink: 0; gap: 2px; padding: 3px;
      border: 1px solid var(--borde); border-radius: 10px; background: var(--fondo);
    }
    .selector-tema button {
      min-height: 30px; padding: 0 12px; border: none; border-radius: 7px; background: transparent;
      color: var(--texto-suave); font: inherit; font-size: 0.82rem; cursor: pointer;
    }
    .selector-tema button.activo { background: var(--primario); color: #141414; font-weight: 600; }
    @media (max-width: 640px) {
      .ajustes .fila-opcion { gap: 10px !important; }
      .ajuste-icono { flex-basis: 32px; height: 32px; font-size: 0.95rem; }
      .ajuste-logo { flex-basis: 32px; width: 32px; height: 32px; }
      .selector-tema button { min-height: 26px; padding: 0 9px; font-size: 0.72rem; }
    }
    .btn-peligro {
      background: var(--peligro);
      color: #fff;
    }
    .mini {
      width: 100%;
      min-height: 36px;
      padding: 4px 8px;
      border: 1px solid var(--borde);
      border-radius: 6px;
      font: inherit;
    }
    td .btn {
      min-height: 32px;
      padding: 0 10px;
      margin-left: 4px;
    }
  `,
})
export class ConfiguracionComponent implements OnInit {
  private readonly tallerApi = inject(TallerApi);
  private readonly serviciosApi = inject(ServiciosApi);
  private readonly sync = inject(SyncService);
  readonly auth = inject(AuthService);
  readonly temas = inject(TemaService);
  readonly pwa = inject(PwaService);
  readonly esAdmin = this.auth.tieneRol('ADMIN');
  readonly guiaPwa = signal<string | null>(null);

  readonly servicios = signal<Servicio[]>([]);
  readonly frecuentes = signal<{ nombre: string; frecuencia: number; precioSugerido: number }[]>([]);
  filtroFrecuentes = '';
  readonly editando = signal<string | null>(null);
  readonly procesando = signal(false);
  readonly error = signal<string | null>(null);
  readonly aviso = signal<string | null>(null);

  taller = { nombre: '', direccion: '', telefono: '' };
  nuevo = { nombre: '', precio: null as number | null, horasEstimadas: null as number | null };
  form = { nombre: '', precio: 0, horasEstimadas: null as number | null };

  async salir() {
    await this.sync.limpiarCache();
    this.auth.logout();
  }

  async instalarApp() {
    this.guiaPwa.set(null);
    const res = await this.pwa.intentarInstalar();
    if (res.instalada) this.aviso.set(res.mensaje);
    else this.guiaPwa.set(res.mensaje);
  }

  async ngOnInit() {
    if (!this.esAdmin) return;
    try {
      const t = await firstValueFrom(this.tallerApi.obtener());
      this.taller = { nombre: t.nombre, direccion: t.direccion ?? '', telefono: t.telefono ?? '' };
      await this.cargarServicios();
      await this.cargarFrecuentes();
    } catch (err) {
      this.error.set(mensajeError(err));
    }
  }

  guardarTaller() {
    this.ejecutar(async () => {
      await firstValueFrom(this.tallerApi.actualizar(this.taller));
      this.aviso.set('Datos del taller guardados.');
    });
  }

  crearServicio() {
    this.ejecutar(async () => {
      await firstValueFrom(
        this.serviciosApi.crear({
          nombre: this.nuevo.nombre.trim(),
          precio: Number(this.nuevo.precio),
          horasEstimadas: this.nuevo.horasEstimadas != null ? Number(this.nuevo.horasEstimadas) : null,
        }),
      );
      this.nuevo = { nombre: '', precio: null, horasEstimadas: null };
      await this.cargarServicios();
      await this.cargarFrecuentes();
    });
  }

  frecuentesFiltrados() {
    const q = this.filtroFrecuentes.trim().toLocaleLowerCase();
    return this.frecuentes().filter((s) => s.nombre.toLocaleLowerCase().includes(q));
  }

  agregarFrecuente(s: { nombre: string; frecuencia: number; precioSugerido: number }) {
    this.ejecutar(async () => {
      await firstValueFrom(this.serviciosApi.crear({ nombre: s.nombre, precio: Number(s.precioSugerido), horasEstimadas: null }));
      this.aviso.set(`“${s.nombre}” agregado al catálogo.`);
      await this.cargarServicios();
      await this.cargarFrecuentes();
    });
  }

  editar(s: Servicio) {
    this.form = { nombre: s.nombre, precio: s.precio, horasEstimadas: s.horasEstimadas };
    this.editando.set(s.id);
  }

  guardarServicio(s: Servicio) {
    this.ejecutar(async () => {
      await firstValueFrom(
        this.serviciosApi.actualizar(s.id, {
          nombre: this.form.nombre.trim(),
          precio: Number(this.form.precio),
          horasEstimadas: this.form.horasEstimadas != null ? Number(this.form.horasEstimadas) : null,
        }),
      );
      this.editando.set(null);
      await this.cargarServicios();
    });
  }

  alternar(s: Servicio) {
    this.ejecutar(async () => {
      await firstValueFrom(this.serviciosApi.actualizar(s.id, { activo: !s.activo }));
      await this.cargarServicios();
    });
  }

  private async cargarServicios() {
    this.servicios.set(await firstValueFrom(this.serviciosApi.listar(true)));
  }

  private async cargarFrecuentes() {
    const lista = await firstValueFrom(this.serviciosApi.frecuentes());
    this.frecuentes.set(lista.map((s) => ({ nombre: s.nombre, frecuencia: s.frecuencia, precioSugerido: Number(s.precio_sugerido) })));
  }

  private async ejecutar(accion: () => Promise<void>) {
    this.procesando.set(true);
    this.error.set(null);
    this.aviso.set(null);
    try {
      await accion();
      // La copia offline (catálogo y datos del taller) se actualiza.
      await this.sync.descargarSnapshot().catch(() => {});
    } catch (err) {
      this.error.set(mensajeError(err));
    } finally {
      this.procesando.set(false);
    }
  }
}
