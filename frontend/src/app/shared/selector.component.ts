import { Component, ElementRef, computed, input, output, viewChild } from '@angular/core';

export interface OpcionSelector {
  valor: string;
  texto: string;
}

/**
 * Lista de opciones con los colores de la aplicación. En el celular sube desde
 * abajo; en pantallas grandes se abre junto al campo. Usa <dialog>, que ya
 * resuelve el foco, la tecla Escape y el bloqueo del fondo.
 */
@Component({
  selector: 'app-selector',
  standalone: true,
  template: `
    <button #boton type="button" class="campo-selector" [id]="idCampo()" [class.con-valor]="valor()"
      aria-haspopup="dialog" [attr.aria-label]="etiqueta() + ': ' + texto()" (click)="abrir()">
      <span>{{ texto() }}</span>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
    </button>

    <dialog #panel [attr.aria-label]="etiqueta()" (click)="clicFuera($event)" (keydown)="teclas($event)">
      <div class="hoja">
        <div class="cabecera">
          <strong>{{ etiqueta() }}</strong>
          <button type="button" class="cerrar" aria-label="Cerrar" (click)="panel.close()">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12" /></svg>
          </button>
        </div>
        <div class="opciones">
          @for (o of opciones(); track o.valor) {
            <button type="button" class="opcion" [class.elegida]="o.valor === valor()"
              [attr.aria-pressed]="o.valor === valor()" (click)="elegir(o.valor)">
              <span>{{ o.texto }}</span>
              @if (o.valor === valor()) {
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>
              }
            </button>
          }
        </div>
      </div>
    </dialog>
  `,
  styles: `
    :host { display: block; min-width: 0; }
    svg { flex: none; width: 18px; height: 18px; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
    button { font: inherit; cursor: pointer; }
    .campo-selector {
      width: 100%; min-height: 44px; padding: 8px 12px; box-sizing: border-box;
      display: flex; align-items: center; justify-content: space-between; gap: 8px;
      border: 1px solid var(--borde-fuerte); border-radius: 10px; background: var(--superficie); color: var(--texto); text-align: left;
    }
    .campo-selector span { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .campo-selector.con-valor { border-color: var(--primario); }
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
    .opciones { overflow-y: auto; overscroll-behavior: contain; padding: 6px; min-height: 0; }
    .opcion {
      width: 100%; min-height: 40px; padding: 8px 10px; display: flex; align-items: center; justify-content: space-between; gap: 10px;
      border: none; border-radius: 8px; background: transparent; color: var(--texto); text-align: left; font-size: 0.92rem;
    }
    .opcion:hover { background: var(--borde); }
    .opcion.elegida { font-weight: 600; }
    .opcion.elegida svg { color: var(--primario-claro); }

    @media (max-width: 640px) {
      .campo-selector { min-height: 36px; padding: 4px 8px; font-size: 0.85rem; }
      dialog {
        position: fixed; inset: auto 0 0 0; width: 100%; max-height: 75vh;
        border-width: 1px 0 0; border-radius: 18px 18px 0 0; animation: subir 0.2s ease-out;
      }
      dialog::backdrop { background: rgba(0, 0, 0, 0.55); }
      .cabecera { display: flex; align-items: center; justify-content: space-between; padding: 12px 10px 8px 18px; border-bottom: 1px solid var(--borde); }
      .cerrar { display: inline-flex; align-items: center; justify-content: center; width: 40px; height: 40px; border: none; background: transparent; color: var(--texto-suave); }
      .opciones { padding: 6px 8px calc(10px + env(safe-area-inset-bottom)); }
      .opcion { min-height: 46px; padding: 8px 10px; font-size: 0.95rem; }
    }
    @keyframes subir { from { transform: translateY(100%); } }
    @media (prefers-reduced-motion: reduce) { dialog { animation: none !important; } }
  `,
})
export class SelectorComponent {
  readonly idCampo = input.required<string>();
  readonly etiqueta = input.required<string>();
  readonly opciones = input.required<OpcionSelector[]>();
  readonly valor = input('');
  readonly elegido = output<string>();

  readonly texto = computed(() => (this.opciones().find((o) => o.valor === this.valor()) ?? this.opciones()[0])?.texto ?? '');

  private readonly boton = viewChild.required<ElementRef<HTMLButtonElement>>('boton');
  private readonly panel = viewChild.required<ElementRef<HTMLDialogElement>>('panel');

  abrir() {
    const d = this.panel().nativeElement;
    if (d.open) return;
    this.ubicar(d);
    d.showModal();
    (d.querySelector<HTMLElement>('.opcion.elegida') ?? d.querySelector<HTMLElement>('.opcion'))?.focus();
  }

  elegir(valor: string) {
    this.panel().nativeElement.close();
    if (valor !== this.valor()) this.elegido.emit(valor);
  }

  /** El fondo del diálogo cuenta como el propio <dialog>; las opciones, no. */
  clicFuera(e: Event) {
    if (e.target === this.panel().nativeElement) this.panel().nativeElement.close();
  }

  teclas(e: KeyboardEvent) {
    const lista = Array.from(this.panel().nativeElement.querySelectorAll<HTMLElement>('.opcion'));
    const actual = lista.indexOf(document.activeElement as HTMLElement);
    const destino = { ArrowDown: actual + 1, ArrowUp: actual - 1, Home: 0, End: lista.length - 1 }[e.key];
    if (destino === undefined) return;
    e.preventDefault();
    lista[Math.max(0, Math.min(destino, lista.length - 1))]?.focus();
  }

  /** Pantalla grande: debajo del campo, o encima si abajo no entra. En el celular lo ubica el CSS. */
  private ubicar(d: HTMLDialogElement) {
    d.removeAttribute('style');
    if (window.matchMedia('(max-width: 640px)').matches) return;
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
