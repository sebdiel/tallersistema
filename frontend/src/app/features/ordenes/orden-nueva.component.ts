import { Component, OnInit, computed, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { mensajeError } from '../../core/auth.interceptor';
import { CampoError, campoDelError } from '../../core/campo-error';
import { ConexionService } from '../../core/conexion.service';
import { DatosService } from '../../core/datos.service';
import { Cliente, OrdenTrabajo, Vehiculo } from '../../core/models';
import { IconoComponent } from '../../layout/icono.component';
import { SelectorComponent } from '../../shared/selector.component';

type Modo = 'existente' | 'nuevo';

interface DiaAgenda {
  fecha: string;
  num: number;
  semana: string;
  mes: string;
  ordenes: OrdenTrabajo[];
}

const aIso = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const hoyLocal = () => aIso(new Date());

/** HU-09: recepción del vehículo y apertura de la orden de trabajo. */
@Component({
  selector: 'app-orden-nueva',
  standalone: true,
  imports: [IconoComponent, ReactiveFormsModule, RouterLink, SelectorComponent],
  template: `
    <div class="pagina">
      <div class="encabezado">
        <div>
          <a routerLink="/ordenes">← Órdenes</a>
          <h1>Recibir vehículo</h1>
        </div>
      </div>

      @if (!conexion.enLinea()) {
        <div class="alerta alerta-warn">
          Sin conexión: la orden se guardará en este dispositivo y se enviará al servidor cuando vuelva internet.
        </div>
      }

      <!-- 1. Vehículo -->
      <section class="card">
        <h2>1. Tipo de atención</h2>
        <div class="campo" [class.invalido]="form.controls.tipoAtencion.touched && form.controls.tipoAtencion.invalid">
          <label class="req" for="tipo-atencion">¿Qué atención necesita?</label>
          <app-selector idCampo="tipo-atencion" etiqueta="Tipo de atención" vacio="Seleccione el tipo de atención…"
            descripcionId="ayuda-tipo-atencion" [opciones]="opcionesAtencion" [formControl]="form.controls.tipoAtencion" />
          <span id="ayuda-tipo-atencion" class="item-sub">Servicio directo: trabajo solicitado, como cambio de aceite. Diagnóstico general: revisar el vehículo e identificar fallas antes de iniciar el trabajo.</span>
        </div>
      </section>
      <section class="card">
        <h2>2. Vehículo</h2>

        @if (modo() === 'existente') {
          @if (vehiculo(); as v) {
            <div class="item" style="box-shadow: none; border: 1px solid var(--borde)" [class.marca-error]="campoError() === 'vehiculo'">
              <div>
                <div class="item-titulo">{{ v.marca }} {{ v.modelo }} {{ v.anio ?? '' }}</div>
                <div class="item-sub"><app-icono nombre="clientes" /> {{ v.cliente?.nombre }} · último km: {{ v.kilometraje }}</div>
              </div>
              <div>
                <span class="placa">{{ v.placa }}</span>
                <button type="button" class="btn btn-sec" style="margin-left: 8px" (click)="cambiarVehiculo()">
                  Cambiar
                </button>
              </div>
            </div>
          } @else {
            <div class="buscador-desplegable">
              <input
                #buscadorVeh
                class="buscador"
                [class.marca-error]="intentado() || campoError() === 'vehiculo'"
                placeholder="Busque por placa, cliente, teléfono o vehículo…"
                autocapitalize="characters"
                (input)="buscarVehiculo($any($event.target).value)"
                (focus)="listaAbierta.set(true)"
                (blur)="listaAbierta.set(false)"
                (keydown.escape)="$any($event.target).blur()"
              />
              <!-- Flecha como en las listas desplegables: abre o cierra la lista. -->
              <button type="button" class="flecha" aria-label="Mostrar vehículos"
                [class.abierta]="listaAbierta()"
                (mousedown)="$event.preventDefault()"
                (click)="listaAbierta() ? buscadorVeh.blur() : buscadorVeh.focus()">
                <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
                  <path d="M4 6l4 4 4-4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
                </svg>
              </button>
            </div>
            <!-- La lista aparece solo al tocar el buscador o al escribir. -->
            @if (listaAbierta() || consulta()) {
            <ul class="lista" style="margin-top: 8px">
              @for (v of vehiculos(); track v.id) {
                <li>
                  <button type="button" class="item" style="width: 100%; border: none; font: inherit; cursor: pointer; text-align: left" (mousedown)="$event.preventDefault()" (click)="elegirVehiculo(v)">
                    <div>
                      <div class="item-titulo">{{ v.marca }} {{ v.modelo }}</div>
                      <div class="item-sub"><app-icono nombre="clientes" /> {{ v.cliente?.nombre }}</div>
                    </div>
                    <span class="placa">{{ v.placa }}</span>
                  </button>
                </li>
              } @empty {
                <li class="sin-vehiculo">
                  <span>No se encontró el vehículo.</span>
                  <a class="btn btn-sec enlace-nuevo" routerLink="/vehiculos/nuevo" (mousedown)="$event.preventDefault()">+ Nuevo vehículo</a>
                </li>
              }
            </ul>
            }
          }
        } @else {
          <div class="item resumen-nuevo">
            <div>
              <div class="item-titulo">
                <app-icono nombre="agregar" /> Vehículo nuevo:
                {{ nuevo.value.marca || '—' }} {{ nuevo.value.modelo }} {{ nuevo.value.anio ?? '' }}
              </div>
              <div class="item-sub">
                <app-icono nombre="clientes" />
                {{ clienteNuevo() ? (cliente.value.nombre || 'Cliente nuevo') : (nombreClienteElegido() || 'Sin propietario') }}
              </div>
            </div>
            <div>
              @if (nuevo.value.placa) {
                <span class="placa">{{ nuevo.value.placa }}</span>
              }
              <button type="button" class="btn btn-sec" style="margin-left: 8px" (click)="modalNuevo.set(true)">Editar</button>
            </div>
          </div>
        }
      </section>

      <!-- 2. Recepción -->
      <form class="card" [formGroup]="form" (ngSubmit)="guardar()">
        <h2>3. Recepción</h2>
        <div class="campo">
          <label class="req" for="problema">Motivo de ingreso</label>
          <textarea id="problema" rows="3" formControlName="problemaReportado" placeholder="Ej.: ruido al frenar, cambio de aceite"></textarea>
        </div>

        <div class="grid-2" style="margin-top: 12px">
          <div class="campo">
            <label class="req" for="km">Kilometraje de ingreso</label>
            <input id="km" [class.marca-error]="campoError() === 'kilometraje'" type="number" inputmode="numeric" min="0" formControlName="kilometrajeIngreso" />
          </div>
          <!-- RN-27: lo que se le dijo al cliente "más o menos" -->
          <div class="campo">
            <label for="costo">Costo estimado (Bs)</label>
            <input id="costo" type="number" inputmode="decimal" min="0" step="0.01" formControlName="costoEstimado" placeholder="Opcional, ej.: 500" />
          </div>
        </div>
        <!-- RN-26: fecha de entrega acordada con el cliente -->
        <div class="campo" style="margin-top: 12px">
          <label>¿Para cuándo lo necesita el cliente?</label>
          <div class="calendario">
            @for (d of dias(); track d.fecha) {
              <button type="button" class="dia" [class.elegido]="entrega() === d.fecha"
                [class.ocupado]="d.ordenes.length > 0" (click)="elegirDia(d)">
                <span class="dsem">{{ d.semana }}</span>
                <strong>{{ d.num }}</strong>
                <span class="dmes">{{ d.mes }}</span>
                <span class="destado">{{ d.ordenes.length ? d.ordenes.length + ' por entregar' : 'Libre' }}</span>
              </button>
            }
          </div>
          <div class="fila-fecha">
            <span class="item-sub">Otra fecha:</span>
            <input type="date" [class.marca-error]="campoError() === 'entrega'" [min]="hoy" [value]="entrega() ?? ''" (change)="elegirFecha($any($event.target).value)" />
            @if (entrega()) {
              <span class="etiqueta-entrega">Entrega: {{ formatear(entrega()!) }}</span>
              <button type="button" class="btn btn-sec" style="min-height: 32px" (click)="entrega.set(null)">Quitar</button>
            }
          </div>
        </div>

        <div class="campo" style="margin-top: 12px">
          <label for="obs">Estado del vehículo al ingresar</label>
          <textarea id="obs" rows="2" formControlName="observacionesRecepcion" placeholder="Rayones, objetos dejados, nivel de combustible…"></textarea>
        </div>

        <div class="fotos" role="group" aria-labelledby="fotos-titulo">
          <div class="fotos-cab">
            <div>
              <strong id="fotos-titulo">Fotos de recepción</strong> <span class="fotos-nota">(opcional)</span>
              <p class="fotos-nota">Se guardan con la orden, incluso sin conexión.</p>
            </div>
            <span class="fotos-cuenta" [class.con-fotos]="fotos().length" [attr.aria-label]="fotos().length + ' de 5 fotos'">{{ fotos().length }}/5</span>
          </div>
          @if (fotos().length < 5) {
            <div class="fotos-botones">
              <button type="button" class="foto-boton" (click)="camara.click()" [disabled]="procesandoFotos()">
                <span class="foto-icono"><app-icono nombre="camara" /></span> Tomar foto
              </button>
              <button type="button" class="foto-boton" (click)="galeria.click()" [disabled]="procesandoFotos()">
                <span class="foto-icono"><app-icono nombre="imagen" /></span> Subir imágenes
              </button>
            </div>
          }
          <input #camara type="file" accept="image/jpeg,image/png,image/webp" capture="environment" hidden (change)="agregarFotos($event)" />
          <input #galeria type="file" accept="image/jpeg,image/png,image/webp" multiple hidden (change)="agregarFotos($event)" />
          @if (procesandoFotos()) { <p class="fotos-nota" role="status">Preparando fotos…</p> }
          @if (errorFotos()) { <p class="alerta alerta-error" role="alert">{{ errorFotos() }}</p> }
          @if (fotos().length) {
            <div class="fotos-lista">
              @for (foto of fotos(); track $index; let i = $index) {
                <div class="foto">
                  <img [src]="foto" [alt]="'Foto de recepción ' + (i + 1)" />
                  <button type="button" class="quitar-foto" [attr.aria-label]="'Quitar foto ' + (i + 1)" title="Quitar foto" (click)="quitarFoto(i)" [disabled]="procesandoFotos()"><app-icono nombre="quitar" /></button>
                </div>
              }
            </div>
          }
        </div>

        <!-- Junto al botón: es donde está mirando quien acaba de enviar. -->
        @if (error()) {
          <div class="alerta alerta-error error-envio" role="alert">{{ error() }}</div>
        }
        <div class="acciones">
          <a class="btn btn-sec" routerLink="/ordenes">Cancelar</a>
          <button class="btn" type="submit" [disabled]="guardando() || procesandoFotos()">
            {{ guardando() ? 'Guardando…' : 'Abrir orden de trabajo' }}
          </button>
        </div>
      </form>
    </div>

    @if (modalNuevo()) {
      <div class="modal-velo" (click)="cerrarNuevo()">
        <div class="modal-form" role="dialog" aria-modal="true" (click)="$event.stopPropagation()">
          <div class="modal-form-cab">
            <h2><app-icono nombre="vehiculos" /> Registrar vehículo nuevo</h2>
            <button type="button" class="cerrar" (click)="cerrarNuevo()" aria-label="Cerrar"><app-icono nombre="quitar" /></button>
          </div>
          @if (errorNuevo()) {
            <div class="alerta alerta-error">{{ errorNuevo() }}</div>
          }
          <form [formGroup]="nuevo" class="grid-2">
            <div class="campo">
              <label class="req" for="placa">Placa</label>
              <input id="placa" formControlName="placa" autocapitalize="characters" placeholder="2345ABC" />
            </div>
            <div class="campo">
              <label for="anio">Año</label>
              <input id="anio" type="number" inputmode="numeric" formControlName="anio" />
            </div>
            <div class="campo">
              <label class="req" for="marca">Marca</label>
              <input id="marca" formControlName="marca" />
            </div>
            <div class="campo">
              <label class="req" for="modelo">Modelo</label>
              <input id="modelo" formControlName="modelo" />
            </div>
          </form>

          <h2 style="margin-top: 16px">Propietario</h2>
          <div class="filtros" style="margin-top: 0">
            @if (clienteNuevo()) {
              <button type="button" (click)="clienteNuevo.set(false)">Usar cliente seleccionado</button>
            }
            <button type="button" [class.activo]="clienteNuevo()" (click)="clienteNuevo.set(true)">Cliente nuevo</button>
          </div>
          @if (clienteNuevo()) {
            <form [formGroup]="cliente" class="grid-2">
              <div class="campo">
                <label class="req" for="cnombre">Nombre</label>
                <input id="cnombre" formControlName="nombre" />
              </div>
              <div class="campo">
                <label class="req" for="ctel">Teléfono</label>
                <input id="ctel" type="tel" inputmode="tel" formControlName="telefono" />
              </div>
              <div class="campo">
                <label for="cci">CI / NIT</label>
                <input id="cci" formControlName="ciNit" />
              </div>
            </form>
          } @else {
            <div class="campo">
              @if (clienteId.value && nombreClienteElegido()) {
                <div class="item-sub">Propietario seleccionado</div>
                <strong>{{ nombreClienteElegido() }}</strong>
              } @else {
              <app-selector idCampo="propietario" etiqueta="Propietario" vacio="Seleccione…" buscar="remoto" style="margin-top: 6px"
                [opciones]="opcionesCliente()" [formControl]="clienteId" (busqueda)="buscarPropietario($event)" />
              }
            </div>
          }
          <div class="acciones">
            <button type="button" class="btn btn-sec" (click)="cerrarNuevo()">Cancelar</button>
            <button type="button" class="btn" (click)="confirmarNuevo()">Listo</button>
          </div>
        </div>
      </div>
    }

    @if (confirmar(); as c) {
      <div class="modal-velo">
        <div class="modal-aviso" role="alertdialog" aria-modal="true">
          <div class="modal-icono"><app-icono nombre="alerta" /></div>
          <h2>Ese día ya tiene {{ c.ordenes.length }} vehículo(s) por entregar</h2>
          <p>{{ formatear(c.fecha) }}</p>
          <ul class="lista-ocupados">
            @for (o of c.ordenes; track o.id) {
              <li><span class="placa">{{ o.vehiculo?.placa }}</span> {{ o.vehiculo?.marca }} {{ o.vehiculo?.modelo }} · {{ o.cliente?.nombre }}</li>
            }
          </ul>
          <p class="modal-nota">¿Puede entregar también este vehículo ese día?</p>
          <button type="button" class="modal-boton" (click)="aceptarDia()">Sí, acepto esa fecha</button>
          <button type="button" class="btn btn-sec" style="width: 100%; margin-top: 8px" (click)="confirmar.set(null)">Elegir otro día</button>
        </div>
      </div>
    }
  `,
  styles: `
    :host { display: block; }
    .sin-vehiculo { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 2px 0; color: var(--texto-suave); font-size: 0.85rem; }
    .enlace-nuevo { flex: none; min-height: 34px !important; height: 34px !important; padding: 0 12px !important; font-size: 0.8rem !important; border-radius: 10px; }
    .buscador-desplegable { position: relative; }
    .buscador-desplegable .buscador { width: 100%; padding-right: 44px; }
    .buscador-desplegable .flecha {
      position: absolute; top: 50%; right: 8px; transform: translateY(-50%);
      display: grid; place-items: center; width: 32px; height: 32px;
      border: none; border-radius: 8px; background: transparent;
      color: var(--texto); cursor: pointer;
    }
    .buscador-desplegable .flecha svg { transition: transform 0.15s ease; }
    .buscador-desplegable .flecha.abierta svg { transform: rotate(180deg); }
    .error-envio { margin: 16px 0 0; }
    .fotos { display: flex; flex-direction: column; gap: 12px; margin-top: 20px; }
    .fotos-cab { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; }
    .fotos-cab strong { margin-right: 4px; font-size: 0.95rem; }
    .fotos-nota { margin: 2px 0 0; font-size: 0.82rem; color: var(--texto-suave); }
    .fotos-cuenta { flex: none; padding: 3px 10px; border: 1px solid var(--borde); border-radius: 999px;
      font-size: 0.78rem; font-weight: 600; font-variant-numeric: tabular-nums; color: var(--texto-suave); }
    .fotos-cuenta.con-fotos { border-color: #f5b301; background: #f5b301; color: #1a1a1a; }
    .fotos-botones { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
    .foto-boton { display: flex; align-items: center; justify-content: center; gap: 12px; min-height: 72px; padding: 12px;
      border: 1.5px dashed color-mix(in srgb, var(--texto) 32%, transparent); border-radius: 12px; background: transparent; color: var(--texto);
      font: inherit; font-size: 0.92rem; font-weight: 600; cursor: pointer; transition: border-color 0.15s, background 0.15s; }
    .foto-boton:hover:not(:disabled) { border-color: #f5b301; background: #f5b30114; }
    .foto-boton:focus-visible { outline: 3px solid var(--primario); outline-offset: 2px; }
    .foto-boton:disabled { opacity: 0.5; cursor: wait; }
    .foto-icono { display: grid; place-items: center; flex: none; width: 40px; height: 40px; border-radius: 50%;
      background: #f5b301; color: #1a1a1a; font-size: 1.25rem; }
    .fotos-lista { display: grid; grid-template-columns: repeat(5, 1fr); gap: 10px; }
    .foto { position: relative; }
    .foto img { display: block; width: 100%; aspect-ratio: 4 / 3; object-fit: cover; border-radius: 10px; border: 1px solid var(--borde); }
    @media (max-width: 640px) {
      .foto-boton { flex-direction: column; gap: 8px; padding: 14px 8px; font-size: 0.85rem; }
      .fotos-lista { grid-template-columns: repeat(3, 1fr); gap: 8px; }
    }
    .quitar-foto { position: absolute; top: 4px; right: 4px; width: 32px; height: 32px;
      display: inline-flex; align-items: center; justify-content: center; padding: 0;
      border: 1px solid #ffffff80; border-radius: 50%; background: #000c; color: #fff;
      cursor: pointer; font-size: 18px; box-shadow: 0 2px 6px #0004; }
    .quitar-foto:hover { background: #b91c1c; }
    .quitar-foto:focus-visible { outline: 3px solid var(--primario); outline-offset: 2px; }
    .quitar-foto:disabled { opacity: .5; cursor: wait; }
    .modal-form { width: 100%; max-width: 620px; max-height: 90vh; overflow-y: auto; padding: 22px; border-radius: 16px;
      background: var(--superficie); color: var(--texto); border-top: 5px solid #f5b301; box-shadow: 0 20px 50px rgba(0, 0, 0, 0.5); }
    .modal-form-cab { display: flex; align-items: center; justify-content: space-between; margin-bottom: 12px; }
    .modal-form-cab h2 { margin: 0; display: flex; align-items: center; gap: 8px; }
    .cerrar { display: inline-flex; padding: 6px; border: none; border-radius: 8px; background: transparent;
      color: var(--texto-suave); font-size: 1.2rem; cursor: pointer; }
    .cerrar:hover { color: var(--texto); background: #ffffff12; }
    .resumen-nuevo { box-shadow: none; border: 1px dashed #f5b301; }
    .calendario { display: grid; grid-template-columns: repeat(auto-fill, minmax(76px, 1fr)); gap: 8px; }
    .dia { display: flex; flex-direction: column; align-items: center; gap: 2px; padding: 8px 4px; border-radius: 10px;
      border: 1px solid var(--borde); background: var(--superficie); color: var(--texto); font: inherit; cursor: pointer; }
    .dia strong { font-size: 1.3rem; }
    /* Celular: los días en una sola fila que se desliza de lado. */
    @media (max-width: 640px) {
      .calendario { display: flex; overflow-x: auto; gap: 6px; padding-bottom: 6px; scroll-snap-type: x proximity; }
      .dia { flex: 0 0 64px; padding: 6px 2px; scroll-snap-align: start; }
      .dia strong { font-size: 1.1rem; }
    }
    .dsem, .dmes { font-size: 0.72rem; text-transform: uppercase; color: var(--texto-suave); }
    .destado { font-size: 0.7rem; color: #16a34a; font-weight: 600; }
    .dia.ocupado { border-color: #d97706; }
    .dia.ocupado .destado { color: #d97706; }
    .dia.elegido { background: #f5b301; border-color: #f5b301; color: #1a1a1a; }
    .dia.elegido .dsem, .dia.elegido .dmes, .dia.elegido .destado { color: #1a1a1a; }
    .fila-fecha { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin-top: 10px; }
    .fila-fecha input { width: auto; }
    .etiqueta-entrega { padding: 4px 10px; border-radius: 999px; background: #f5b30122; font-weight: 600; font-size: 0.85rem; }
    .modal-velo { position: fixed; inset: 0; z-index: 1000; display: flex; align-items: center; justify-content: center;
      padding: 16px; background: rgba(0, 0, 0, 0.6); }
    .modal-aviso { width: 100%; max-width: 420px; padding: 24px; border-radius: 16px; background: var(--superficie);
      color: var(--texto); text-align: center; border-top: 5px solid #f5b301; box-shadow: 0 20px 50px rgba(0, 0, 0, 0.45); }
    .modal-icono { font-size: 2.4rem; color: #f5b301; }
    .modal-aviso h2 { margin: 6px 0; font-size: 1.1rem; }
    .modal-nota { color: var(--texto-suave); font-size: 0.9rem; }
    .modal-boton { width: 100%; margin-top: 10px; padding: 12px; border: none; border-radius: 10px; background: #f5b301;
      color: #1a1a1a; font-weight: 700; font-size: 1rem; cursor: pointer; }
    .lista-ocupados { list-style: none; padding: 0; margin: 10px 0; text-align: left; font-size: 0.9rem; }
    .lista-ocupados li { padding: 6px 0; border-bottom: 1px solid var(--borde); }
  `,
})
export class OrdenNuevaComponent implements OnInit {
  private readonly datos = inject(DatosService);
  private readonly router = inject(Router);
  private readonly fb = inject(FormBuilder);
  readonly conexion = inject(ConexionService);

  /** Query param opcional para preseleccionar el vehículo. */
  readonly placa = input<string>();

  readonly modo = signal<Modo>('existente');
  readonly clienteNuevo = signal(false);
  /** Ventana emergente para registrar vehículo (y dueño) nuevos. */
  readonly modalNuevo = signal(false);
  readonly errorNuevo = signal<string | null>(null);
  private nuevoConfirmado = false;
  readonly vehiculo = signal<Vehiculo | null>(null);
  readonly vehiculos = signal<Vehiculo[]>([]);
  /** Lista de vehículos visible solo con el buscador enfocado o con texto escrito. */
  readonly listaAbierta = signal(false);
  readonly consulta = signal('');
  readonly clientes = signal<Cliente[]>([]);
  readonly opcionesCliente = computed(() => this.clientes().map((c) => ({ valor: c.id, texto: c.nombre, detalle: c.telefono })));
  readonly opcionesAtencion = [
    { valor: 'DIRECTO', texto: 'Servicio directo' },
    { valor: 'REVISION', texto: 'Diagnóstico general' },
  ];
  private busquedaPropietario = 0;
  readonly guardando = signal(false);
  readonly fotos = signal<string[]>([]);
  readonly procesandoFotos = signal(false);
  readonly errorFotos = signal<string | null>(null);
  readonly error = signal<string | null>(null);
  /** Dato de la orden que se marca en rojo según el aviso. */
  readonly campoError = computed(() => campoDelError(this.error()));
  /** Ya se intentó abrir la orden: se marca también el vehículo si falta. */
  readonly intentado = signal(false);

  // RN-26: agenda de entregas
  readonly hoy = hoyLocal();
  readonly entrega = signal<string | null>(null);
  readonly agenda = signal<Record<string, OrdenTrabajo[]>>({});
  readonly confirmar = signal<DiaAgenda | null>(null);
  readonly dias = computed<DiaAgenda[]>(() => {
    const ag = this.agenda();
    return Array.from({ length: 14 }, (_, i) => {
      const d = new Date();
      d.setDate(d.getDate() + i);
      const fecha = aIso(d);
      return {
        fecha,
        num: d.getDate(),
        semana: i === 0 ? 'Hoy' : i === 1 ? 'Mañana' : d.toLocaleDateString('es-BO', { weekday: 'short' }),
        mes: d.toLocaleDateString('es-BO', { month: 'short' }),
        ordenes: ag[fecha] ?? [],
      };
    });
  });

  readonly clienteId = this.fb.nonNullable.control('');

  readonly nuevo = this.fb.nonNullable.group({
    placa: ['', [Validators.required, Validators.pattern(/^[0-9A-Za-z\s-]{5,12}$/)]],
    marca: ['', Validators.required],
    modelo: ['', Validators.required],
    anio: [null as number | null],
  });

  readonly cliente = this.fb.nonNullable.group({
    nombre: ['', [Validators.required, Validators.minLength(3)]],
    telefono: ['', [Validators.required, Validators.pattern(/^[0-9+\s-]{7,20}$/)]],
    ciNit: [''],
  });

  readonly form = this.fb.nonNullable.group({
    tipoAtencion: ['' as '' | 'DIRECTO' | 'REVISION', Validators.required],
    problemaReportado: ['', [Validators.required, Validators.minLength(5)]],
    kilometrajeIngreso: [0, [Validators.required, Validators.min(0)]],
    observacionesRecepcion: [''],
    costoEstimado: [null as number | null, Validators.min(0)],
  });

  constructor() {
    const c = this.form.controls;
    c.tipoAtencion.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => this.corregido('tipo'));
    c.kilometrajeIngreso.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => this.corregido('kilometraje'));
  }

  async ngOnInit() {
    this.datos.agendaEntregas().then((a) => this.agenda.set(a)).catch(() => {});
    // ?placa=XXX preselecciona el vehículo (enlace desde la ficha del vehículo).
    const lista = await this.datos.buscarVehiculos(this.placa() ?? '');
    this.vehiculos.set(lista);
    const v = this.placa() ? lista.find((x) => x.placa === this.placa()) : undefined;
    if (v) this.elegirVehiculo(v);
  }

  elegirDia(d: DiaAgenda) {
    if (d.ordenes.length) this.confirmar.set(d);
    else this.entrega.set(d.fecha);
  }

  elegirFecha(fecha: string) {
    if (!fecha) return this.entrega.set(null);
    this.corregido('entrega');
    if (fecha < this.hoy) return this.error.set('La fecha de entrega no puede ser anterior a hoy');
    this.elegirDia({ fecha, num: 0, semana: '', mes: '', ordenes: this.agenda()[fecha] ?? [] });
  }

  aceptarDia() {
    this.entrega.set(this.confirmar()!.fecha);
    this.confirmar.set(null);
  }

  formatear(fecha: string) {
    return new Date(fecha + 'T12:00:00').toLocaleDateString('es-BO', { weekday: 'long', day: 'numeric', month: 'long' });
  }

  /** Vuelve al buscador vacío, con la lista cerrada hasta que se lo toque. */
  cambiarVehiculo() {
    this.vehiculo.set(null);
    this.buscarVehiculo('');
  }

  async buscarVehiculo(q: string) {
    this.consulta.set(q.trim());
    try {
      this.vehiculos.set(await this.datos.buscarVehiculos(q));
    } catch (err) {
      this.error.set(mensajeError(err));
    }
  }

  /** Al corregir el dato observado, el aviso ya no corresponde. */
  private corregido(...campos: CampoError[]) {
    const campo = this.campoError();
    if (campo && campos.includes(campo)) this.error.set(null);
  }

  elegirVehiculo(v: Vehiculo) {
    this.corregido('vehiculo', 'kilometraje');
    this.vehiculo.set(v);
    this.form.controls.kilometrajeIngreso.setValue(v.kilometraje);
  }

  async cambiarANuevo() {
    const propietarioActual = this.vehiculo()?.cliente;
    this.vehiculo.set(null);
    this.modo.set('nuevo');
    this.errorNuevo.set(null);
    this.modalNuevo.set(true);
    const clientes = await this.datos.buscarClientes('');
    // Si se parte de un vehículo existente, reutilizar a su propietario para
    // registrar otro vehículo sin obligar al usuario a buscarlo de nuevo.
    if (propietarioActual?.activo && !clientes.some((c) => c.id === propietarioActual.id)) {
      clientes.unshift(propietarioActual);
    }
    this.clientes.set(clientes);
    if (propietarioActual?.activo) {
      this.clienteId.setValue(propietarioActual.id);
      this.clienteNuevo.set(false);
    }
  }

  /** Valida el vehículo y el dueño antes de cerrar la ventana. */
  confirmarNuevo() {
    this.nuevo.markAllAsTouched();
    if (this.nuevo.invalid) return this.errorNuevo.set('Complete placa, marca y modelo');
    if (this.clienteNuevo()) {
      this.cliente.markAllAsTouched();
      if (this.cliente.invalid) return this.errorNuevo.set('Complete nombre y teléfono del cliente');
    } else if (!this.clienteId.value) {
      return this.errorNuevo.set('Seleccione el propietario');
    }
    this.errorNuevo.set(null);
    this.nuevoConfirmado = true;
    this.modalNuevo.set(false);
  }

  /** Cerrar sin confirmar la primera vez vuelve a "Ya registrado". */
  cerrarNuevo() {
    this.modalNuevo.set(false);
    if (!this.nuevoConfirmado) this.modo.set('existente');
  }

  /** Busca en todos los clientes (también sin conexión), no solo en los primeros de la lista. */
  async buscarPropietario(q: string) {
    const turno = ++this.busquedaPropietario;
    const lista = await this.datos.buscarClientes(q).catch(() => null);
    if (lista && turno === this.busquedaPropietario) this.clientes.set(lista);
  }

  nombreClienteElegido() {
    return this.clientes().find((c) => c.id === this.clienteId.value)?.nombre ?? '';
  }

  quitarFoto(i: number) {
    this.fotos.update(fotos => fotos.filter((_, index) => index !== i));
  }

  async agregarFotos(event: Event) {
    const input = event.target as HTMLInputElement;
    this.errorFotos.set(null);
    this.procesandoFotos.set(true);
    try {
      for (const file of Array.from(input.files ?? [])) {
        if (this.fotos().length >= 5) {
          this.errorFotos.set('Puede agregar hasta 5 fotos.'); break;
        }
        if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 20 * 1024 * 1024) {
          this.errorFotos.set('Use fotos JPG, PNG o WebP de hasta 20 MB.'); continue;
        }
        const bitmap = await createImageBitmap(file);
        try {
          const canvas = document.createElement('canvas');
          let scale = Math.min(1, 1280 / Math.max(bitmap.width, bitmap.height));
          let data = '';
          do {
            canvas.width = Math.max(1, Math.round(bitmap.width * scale));
            canvas.height = Math.max(1, Math.round(bitmap.height * scale));
            const ctx = canvas.getContext('2d');
            if (!ctx) throw new Error('No se pudo procesar la foto');
            ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height);
            ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
            data = canvas.toDataURL('image/jpeg', 0.75);
            scale *= 0.8;
          } while (data.length > 175000 && scale > 0.01);
          if (data.length > 175000) throw new Error('Foto demasiado grande');
          this.fotos.update(fotos => [...fotos, data]);
        } finally { bitmap.close(); }
      }
    } catch { this.errorFotos.set('No se pudo leer una foto. Pruebe con otra imagen.'); }
    finally { this.procesandoFotos.set(false); input.value = ''; }
  }

  async guardar() {
    if (this.procesandoFotos()) return;
    // Marca de una vez todo lo que falta, aunque el aviso nombre solo lo primero.
    this.form.markAllAsTouched();
    this.intentado.set(true);
    const tipoAtencion = this.form.controls.tipoAtencion.value;
    if (tipoAtencion !== 'DIRECTO' && tipoAtencion !== 'REVISION') {
      this.error.set('Seleccione el tipo de atención antes de abrir la orden');
      return;
    }
    this.error.set(null);
    const esNuevo = this.modo() === 'nuevo';

    if (!esNuevo && !this.vehiculo()) return this.error.set('Seleccione el vehículo');
    if (esNuevo) {
      this.nuevo.markAllAsTouched();
      if (this.nuevo.invalid) return this.error.set('Complete los datos del vehículo nuevo');
      if (this.clienteNuevo()) {
        this.cliente.markAllAsTouched();
        if (this.cliente.invalid) return this.error.set('Complete nombre y teléfono del cliente');
      } else if (!this.clienteId.value) {
        return this.error.set('Seleccione el propietario');
      }
    }
    if (this.form.invalid) return this.error.set('Revise el problema, el kilometraje y el costo estimado');

    this.guardando.set(true);
    const f = this.form.getRawValue();
    try {
      const orden = await this.datos.crearOrden({
        vehiculoId: esNuevo ? undefined : this.vehiculo()!.id,
        nuevoVehiculo: esNuevo
          ? { ...this.nuevo.getRawValue(), clienteId: this.clienteNuevo() ? undefined : this.clienteId.value }
          : undefined,
        nuevoCliente: esNuevo && this.clienteNuevo() ? this.cliente.getRawValue() : undefined,
        problemaReportado: f.problemaReportado,
        kilometrajeIngreso: Number(f.kilometrajeIngreso),
        observacionesRecepcion: f.observacionesRecepcion,
        tipoAtencion,
        fotosRecepcion: this.fotos(),
        fechaEntregaEstimada: this.entrega(),
        costoEstimado: f.costoEstimado != null && String(f.costoEstimado) !== '' ? Number(f.costoEstimado) : null,
      });
      this.router.navigate(['/ordenes', orden.id]);
    } catch (err) {
      this.error.set(mensajeError(err));
      this.guardando.set(false);
    }
  }
}
