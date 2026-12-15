import { Component, ElementRef, OnDestroy, computed, forwardRef, input, output, signal, viewChild } from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';

export interface OpcionSelector<T extends string | number = string> {
  valor: T;
  texto: string;
  /** Segunda línea, más suave (teléfono, stock…). */
  detalle?: string;
  deshabilitada?: boolean;
}

const normalizar = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/**
 * Lista de opciones con los colores de la aplicación. En el celular sube desde
 * abajo; en pantallas grandes se abre junto al campo. Usa <dialog>, que ya
 * resuelve el foco, la tecla Escape y el bloqueo del fondo.
 *
 * Se usa como campo de formulario (formControl / ngModel) o con [valor] y (elegido).
 */
@Component({
  selector: 'app-selector',
  standalone: true,
  providers: [{ provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => SelectorComponent), multi: true }],
  template: `
    <button #boton type="button" class="campo-selector" [id]="idCampo()" [class.con-valor]="resaltar() && actual() !== ''"
      [class.sin-elegir]="!opcionActual()" [disabled]="inactivo()" aria-haspopup="dialog"
      [attr.aria-label]="etiqueta() + ': ' + texto()" [attr.aria-describedby]="descripcionId() || null" (click)="abrir()">
      <span>{{ texto() }}</span>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
    </button>

    <dialog #panel [class.con-buscador]="buscar()" [attr.aria-label]="etiqueta()" (click)="clicFuera($event)"
      (keydown)="teclas($event)" (close)="alCerrar()">
      <div class="hoja">
        <div class="cabecera">
          <strong>{{ etiqueta() }}</strong>
          <button type="button" class="cerrar" aria-label="Cerrar" (click)="panel.close()">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12" /></svg>
          </button>
        </div>
        @if (buscar()) {
          <div class="caja-buscar">
            <input #filtro type="text" class="filtro" autocomplete="off" enterkeyhint="done" placeholder="Buscar…"
              [attr.aria-label]="'Buscar ' + etiqueta()" [value]="consulta()" (input)="escribir(filtro.value)" />
          </div>
        }
        <div class="opciones">
          @for (o of visibles(); track o.valor) {
            <button type="button" class="opcion" [class.elegida]="o.valor === actual()" [disabled]="o.deshabilitada"
              [attr.data-valor]="o.valor" [attr.aria-pressed]="o.valor === actual()" (click)="elegir(o.valor)">
              <span>
                {{ o.texto }}
                @if (o.detalle) { <small>{{ o.detalle }}</small> }
              </span>
              @if (o.valor === actual()) {
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>
              }
            </button>
          } @empty {
            <p class="sin-resultados">Sin resultados.</p>
          }
        </div>
      </div>
    </dialog>
  `,
  styles: `
    :host { display: block; min-width: 0; }
    svg { flex: none; width: 18px; height: 18px; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
    button { font: inherit; cursor: pointer; }
    button:disabled { cursor: not-allowed; }
    .campo-selector {
      width: 100%; min-height: 44px; padding: 8px 12px; box-sizing: border-box;
      display: flex; align-items: center; justify-content: space-between; gap: 8px;
      border: 1px solid var(--borde-fuerte); border-radius: 10px; background: var(--superficie); color: var(--texto); text-align: left;
    }
    .campo-selector span { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .campo-selector.sin-elegir { color: var(--texto-suave); }
    .campo-selector.con-valor { border-color: var(--primario); }
    .campo-selector:disabled { opacity: 0.6; }
    :host-context(.campo.invalido) .campo-selector,
    :host(.marca-error) .campo-selector,
    :host(.ng-invalid.ng-touched) .campo-selector { border-color: var(--peligro); }
    button:focus-visible { outline: 2px solid var(--primario-claro); outline-offset: -2px; }

    dialog {
      position: absolute; margin: 0; padding: 0; box-sizing: border-box; overflow: hidden;
      max-width: none; max-height: none;
      border: 1px solid var(--borde-fuerte); border-radius: 12px; background: var(--superficie); color: var(--texto);
      box-shadow: 0 12px 32px rgba(0, 0, 0, 0.28);
    }
    dialog::backdrop { background: transparent; }
    .hoja { display: flex; flex-direction: column; max-height: inherit; }
    .cabecera { display: none; }
    .caja-buscar { padding: 8px 8px 2px; }
    .filtro {
      width: 100%; box-sizing: border-box; min-height: 38px; padding: 0 12px;
      border: 1px solid var(--borde-fuerte); border-radius: 8px; background: var(--fondo); color: var(--texto); font: inherit;
    }
    .filtro:focus { outline: none; border-color: var(--primario-claro); }
    .opciones { overflow-y: auto; overscroll-behavior: contain; padding: 6px; min-height: 0; }
    .opcion {
      width: 100%; min-height: 40px; padding: 8px 10px; display: flex; align-items: center; justify-content: space-between; gap: 10px;
      border: none; border-radius: 8px; background: transparent; color: var(--texto); text-align: left; font-size: 0.92rem;
    }
    .opcion span { min-width: 0; overflow-wrap: anywhere; }
    .opcion small { display: block; margin-top: 1px; font-size: 0.78rem; font-weight: 400; color: var(--texto-suave); }
    .opcion:hover:not(:disabled) { background: var(--borde); }
    .opcion:disabled { opacity: 0.45; }
    .opcion.elegida { font-weight: 600; }
    .opcion.elegida svg { color: var(--primario-claro); }
    .sin-resultados { margin: 0; padding: 18px 10px; text-align: center; font-size: 0.88rem; color: var(--texto-suave); }

    @media (max-width: 640px) {
      .campo-selector { min-height: var(--alto-selector, 36px); padding: 2px 10px; font-size: 0.85rem; }
      :host-context(form.card) .campo-selector { min-height: 34px; padding: 2px 8px; }
      :host-context(.modal-form) .campo-selector { min-height: 32px; }
      dialog {
        position: fixed; inset: auto 0 0 0; width: 100%; max-height: 75vh;
        border-width: 1px 0 0; border-radius: 18px 18px 0 0; animation: subir 0.2s ease-out;
      }
      /* Alto fijo: el buscador y los primeros resultados quedan por encima del teclado. */
      dialog.con-buscador { height: 85vh; max-height: 85vh; }
      dialog::backdrop { background: rgba(0, 0, 0, 0.55); }
      .cabecera { display: flex; align-items: center; justify-content: space-between; padding: 12px 10px 8px 18px; border-bottom: 1px solid var(--borde); }
      .cerrar { display: inline-flex; align-items: center; justify-content: center; width: 40px; height: 40px; border: none; background: transparent; color: var(--texto-suave); }
      .caja-buscar { padding: 10px 14px 4px; }
      .filtro { height: 42px !important; min-height: 42px !important; padding: 0 12px !important; font-size: 16px !important; }
      .opciones { padding: 6px 8px calc(10px + env(safe-area-inset-bottom)); }
      .opcion { min-height: 46px; padding: 8px 10px; font-size: 0.95rem; }
    }
    @keyframes subir { from { transform: translateY(100%); } }
    @media (prefers-reduced-motion: reduce) { dialog { animation: none !important; } }
  `,
})
export class SelectorComponent<T extends string | number = string> implements ControlValueAccessor, OnDestroy {
  readonly idCampo = input.required<string>();
  readonly etiqueta = input.required<string>();
  readonly opciones = input.required<OpcionSelector<T>[]>();
  readonly valor = input<T | ''>('');
  /** Texto cuando no hay nada elegido. Sin él se muestra la primera opción. */
  readonly vacio = input('');
  readonly deshabilitado = input(false);
  /** Marca el borde cuando hay un valor (filtros activos). */
  readonly resaltar = input(false);
  readonly descripcionId = input('');
  /** 'local' filtra estas opciones; 'remoto' pide otras al componente padre con (busqueda). */
  readonly buscar = input<'' | 'local' | 'remoto'>('');
  readonly elegido = output<T>();
  readonly busqueda = output<string>();

  readonly consulta = signal('');
  private readonly deFormulario = signal(false);
  private readonly valorFormulario = signal<T | ''>('');
  private readonly inactivoFormulario = signal(false);

  readonly actual = computed(() => (this.deFormulario() ? this.valorFormulario() : this.valor()));
  readonly inactivo = computed(() => this.deshabilitado() || this.inactivoFormulario());
  readonly opcionActual = computed(() => this.opciones().find((o) => o.valor === this.actual()));
  readonly texto = computed(() => this.opcionActual()?.texto ?? (this.vacio() || this.opciones()[0]?.texto || ''));
  readonly visibles = computed(() => {
    const palabras = normalizar(this.consulta()).split(/\s+/).filter(Boolean);
    if (this.buscar() !== 'local' || !palabras.length) return this.opciones();
    return this.opciones().filter((o) => {
      const texto = normalizar(`${o.texto} ${o.detalle ?? ''}`);
      return palabras.every((p) => texto.includes(p));
    });
  });

  private readonly boton = viewChild.required<ElementRef<HTMLButtonElement>>('boton');
  private readonly panel = viewChild.required<ElementRef<HTMLDialogElement>>('panel');
  private espera?: ReturnType<typeof setTimeout>;
  private alCambiar: (v: T) => void = () => {};
  private alTocar: () => void = () => {};

  // ------------------------------------------------- campo de formulario
  writeValue(v: T | null) {
    this.deFormulario.set(true);
    this.valorFormulario.set(v ?? '');
  }
  registerOnChange(fn: (v: T) => void) {
    this.alCambiar = fn;
  }
  registerOnTouched(fn: () => void) {
    this.alTocar = fn;
  }
  setDisabledState(inactivo: boolean) {
    this.inactivoFormulario.set(inactivo);
  }

  ngOnDestroy() {
    clearTimeout(this.espera);
  }

  abrir() {
    const d = this.panel().nativeElement;
    if (d.open) return;
    this.consulta.set('');
    if (this.buscar() === 'remoto') this.busqueda.emit('');
    this.ubicar(d);
    d.showModal();
    const celular = this.esCelular();
    // En el celular no se enfoca el buscador, para no abrir el teclado sin pedirlo.
    const foco =
      (celular ? null : d.querySelector<HTMLElement>('.filtro')) ??
      d.querySelector<HTMLElement>('.opcion.elegida') ??
      d.querySelector<HTMLElement>(celular && this.buscar() ? '.cerrar' : '.opcion:not(:disabled)');
    foco?.focus();
  }

  elegir(valor: T) {
    const cambio = valor !== this.actual();
    this.panel().nativeElement.close();
    if (!cambio) return;
    if (this.deFormulario()) {
      this.valorFormulario.set(valor);
      this.alCambiar(valor);
    }
    this.elegido.emit(valor);
  }

  escribir(q: string) {
    this.consulta.set(q);
    if (this.buscar() !== 'remoto') return;
    clearTimeout(this.espera);
    this.espera = setTimeout(() => this.busqueda.emit(q), 250);
  }

  alCerrar() {
    clearTimeout(this.espera);
    this.alTocar();
  }

  /** El fondo del diálogo cuenta como el propio <dialog>; las opciones, no. */
  clicFuera(e: Event) {
    if (e.target === this.panel().nativeElement) this.panel().nativeElement.close();
  }

  teclas(e: KeyboardEvent) {
    const enBuscador = (e.target as HTMLElement).classList.contains('filtro');
    // Enter en el buscador no debe enviar el formulario que contiene al campo.
    if (enBuscador && e.key === 'Enter') return e.preventDefault();
    if (enBuscador && (e.key === 'Home' || e.key === 'End')) return;
    const lista = Array.from(this.panel().nativeElement.querySelectorAll<HTMLElement>('.opcion:not(:disabled)'));
    const pos = lista.indexOf(document.activeElement as HTMLElement);
    const destino = { ArrowDown: pos + 1, ArrowUp: pos - 1, Home: 0, End: lista.length - 1 }[e.key];
    if (destino === undefined) return;
    e.preventDefault();
    lista[Math.max(0, Math.min(destino, lista.length - 1))]?.focus();
  }

  private esCelular() {
    return window.matchMedia('(max-width: 640px)').matches;
  }

  /** Pantalla grande: debajo del campo, o encima si abajo no entra. En el celular lo ubica el CSS. */
  private ubicar(d: HTMLDialogElement) {
    d.removeAttribute('style');
    if (this.esCelular()) return;
    const r = this.boton().nativeElement.getBoundingClientRect();
    const abajo = window.innerHeight - r.bottom - 12;
    const arriba = r.top - 12;
    const encima = abajo < 240 && arriba > abajo;
    d.style.left = `${r.left + window.scrollX}px`;
    d.style.width = `${r.width}px`;
    d.style.maxHeight = `${Math.min(360, encima ? arriba : abajo)}px`;
    if (encima) {
      d.style.top = `${r.top + window.scrollY - 4}px`;
      d.style.transform = 'translateY(-100%)';
    } else {
      d.style.top = `${r.bottom + window.scrollY + 4}px`;
    }
  }
}
