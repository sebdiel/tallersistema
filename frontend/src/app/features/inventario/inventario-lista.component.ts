import { IconoComponent } from '../../layout/icono.component';
import { DecimalPipe } from '@angular/common';
import { Component, OnInit, computed, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { combineLatest, debounceTime, startWith } from 'rxjs';
import { mensajeError } from '../../core/auth.interceptor';
import { AuthService } from '../../core/auth.service';
import { DatosService } from '../../core/datos.service';
import { CATEGORIAS, CATEGORIA_TEXTO, Repuesto } from '../../core/models';
import { SelectorComponent } from '../../shared/selector.component';

/** HU-12 / HU-14: inventario de repuestos con alerta de stock bajo. */
@Component({
  selector: 'app-inventario-lista',
  standalone: true,
  imports: [IconoComponent, ReactiveFormsModule, RouterLink, DecimalPipe, SelectorComponent],
  template: `
    <div class="pagina">
      <div class="encabezado">
        <h1>Inventario</h1>
        @if (auth.tieneRol('ADMIN')) {
          <a class="btn" routerLink="/inventario/nuevo">+ Nuevo repuesto</a>
        }
      </div>

      <!-- Stock por categoría: tocar una tarjeta filtra la lista. -->
      @if (resumenCategorias().length) {
        <div class="categorias" role="list" aria-label="Stock por categoría">
          @for (c of resumenCategorias(); track c.valor) {
            <button type="button" role="listitem" class="categoria" [class.activa]="categoriaElegida() === c.valor"
              (click)="categoriaElegida.set(categoriaElegida() === c.valor ? '' : c.valor)">
              <span class="categoria-nombre">{{ c.texto }}</span>
              <span class="categoria-cifra">{{ c.unidades | number }}</span>
              <span class="item-sub">{{ c.productos }} producto(s)
                @if (c.bajo) { · <span class="stock-bajo">{{ c.bajo }} bajo</span> }
              </span>
            </button>
          }
        </div>
      }

      <input class="buscador" type="search" aria-label="Buscar repuestos" placeholder="Buscar por nombre, código, marca o modelo…" [formControl]="busqueda" />
      <div class="grid-2 filtros-inv" style="margin-top: 12px">
        <div class="campo">
          <label for="filtro-marca">Marca del vehículo</label>
          <app-selector [resaltar]="true" idCampo="filtro-marca" etiqueta="Marca del vehículo" [opciones]="opcionesMarca()"
            [valor]="marcaElegida()" (elegido)="elegirMarca($event)" />
        </div>
        <div class="campo">
          <label for="filtro-modelo">Modelo del vehículo</label>
          <app-selector [resaltar]="true" idCampo="filtro-modelo" etiqueta="Modelo del vehículo" [opciones]="opcionesModelo()"
            [valor]="modeloElegido()" (elegido)="modeloElegido.set($event)" />
        </div>
        <div class="campo">
          <label for="filtro-categoria">Categoría</label>
          <app-selector [resaltar]="true" idCampo="filtro-categoria" etiqueta="Categoría" [opciones]="opcionesCategoria"
            [valor]="categoriaElegida()" (elegido)="categoriaElegida.set($event)" />
        </div>
      </div>
      <label class="solo-bajo" style="display: flex; gap: 8px; align-items: center; margin: 12px 0">
        <input type="checkbox" [formControl]="soloBajo" /> Solo stock bajo
      </label>

      @if (error()) {
        <div class="alerta alerta-error">{{ error() }}</div>
      }

      <ul class="lista">
        @for (r of visibles(); track r.id) {
          <li>
            <a class="item" [routerLink]="['/inventario', r.id]">
              <div>
                <div class="item-titulo">{{ r.nombre }}</div>
                <div class="item-sub">
                  {{ r.codigo }} · {{ categoriaTexto[r.categoria ?? 'OTROS'] }}
                  @if (r.marca) { · {{ r.marca }} }
                  @if (r.ubicacion) { · <app-icono nombre="ubicacion" /> {{ r.ubicacion }} }
                </div>
                @if (r.marcaVehiculo || r.modeloVehiculo) {
                  <div class="item-sub">Vehículo: {{ r.marcaVehiculo }} {{ r.modeloVehiculo }}</div>
                }
              </div>
              <div style="text-align: right; white-space: nowrap">
                <div [class.stock-bajo]="r.stock <= r.stockMinimo">
                  {{ r.stock | number }} {{ r.unidad.toLowerCase() }}
                </div>
                <div class="item-sub">Bs {{ r.precioVenta | number: '1.2-2' }}</div>
              </div>
            </a>
          </li>
        } @empty {
          <li class="vacio">{{ cargando() ? 'Cargando…' : 'No hay repuestos.' }}</li>
        }
      </ul>
    </div>
  `,
  styles: `
    .categorias { display: flex; gap: 8px; overflow-x: auto; padding-bottom: 6px; margin-bottom: 12px; }
    .categoria {
      flex: 0 0 auto; min-width: 130px; display: flex; flex-direction: column; align-items: flex-start; gap: 2px;
      padding: 10px 12px; border: 1px solid var(--borde); border-radius: 12px;
      background: var(--superficie); color: var(--texto); font: inherit; text-align: left; cursor: pointer;
    }
    .categoria.activa { border-color: var(--primario); box-shadow: inset 0 0 0 1px var(--primario); }
    .categoria-nombre { font-weight: 600; font-size: 0.9rem; }
    .categoria-cifra { font-size: 1.3rem; font-weight: 700; }
    /* Celular: inventario compacto. */
    @media (max-width: 640px) {
      .encabezado .btn { min-height: 36px; padding: 0 12px; font-size: 0.82rem; }
      .categorias { gap: 6px; margin-bottom: 8px; }
      .categoria { min-width: 96px; padding: 7px 10px; gap: 0; border-radius: 10px; }
      .categoria-nombre { font-size: 0.75rem; }
      .categoria-cifra { font-size: 1rem; line-height: 1.3; }
      .categoria .item-sub { font-size: 0.66rem; }
      .buscador { min-height: 38px; }
      /* Filtros en dos columnas y sin etiquetas: la opción ya dice qué es. */
      .filtros-inv { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px; margin-top: 8px !important; }
      .filtros-inv label { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); }
      .solo-bajo { margin: 8px 0 !important; font-size: 0.85rem; }
      /* Lista de repuestos compacta. */
      :host .lista { gap: 6px !important; }
      :host .lista .item { padding: 7px 10px !important; gap: 8px; align-items: center; }
      :host .lista .item > div:first-child { min-width: 0; }
      :host .lista .item-titulo { font-size: 0.84rem !important; line-height: 1.25; }
      :host .lista .item-sub { font-size: 0.7rem !important; line-height: 1.35; }
      :host .lista .item > div:first-child .item-sub { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      :host .lista .item > div:last-child > div:first-child { font-size: 0.85rem; font-weight: 600; }
    }
  `,
})
export class InventarioListaComponent implements OnInit {
  private readonly datos = inject(DatosService);
  readonly auth = inject(AuthService);

  readonly busqueda = new FormControl('', { nonNullable: true });
  readonly soloBajo = new FormControl(false, { nonNullable: true });
  readonly repuestos = signal<Repuesto[]>([]);
  private readonly catalogo = signal<Repuesto[]>([]);
  readonly opcionesCategoria = [{ valor: '', texto: 'Todas las categorías' }, ...CATEGORIAS];
  readonly categoriaTexto = CATEGORIA_TEXTO;
  /** ?categoria=FRENOS (enlace desde Indicadores) preselecciona el filtro. */
  readonly categoria = input<string>();
  readonly categoriaElegida = signal('');
  /** Existencias agrupadas por categoría (sobre todo el inventario activo). */
  readonly resumenCategorias = computed(() =>
    CATEGORIAS.map((c) => {
      const items = this.catalogo().filter((r) => (r.categoria ?? 'OTROS') === c.valor);
      return {
        ...c,
        productos: items.length,
        unidades: items.reduce((s, r) => s + Number(r.stock), 0),
        bajo: items.filter((r) => r.stockMinimo > 0 && r.stock <= r.stockMinimo).length,
      };
    }).filter((c) => c.productos > 0),
  );
  readonly marcaElegida = signal('');
  readonly modeloElegido = signal('');
  readonly marcas = computed(() => this.opciones(this.catalogo().map(r => r.marcaVehiculo)));
  readonly modelos = computed(() => this.opciones(this.catalogo()
    .filter(r => !this.marcaElegida() || this.igual(r.marcaVehiculo, this.marcaElegida()))
    .map(r => r.modeloVehiculo)));
  readonly opcionesMarca = computed(() => [
    { valor: '', texto: 'Todas las marcas' }, ...this.marcas().map((m) => ({ valor: m, texto: m }))]);
  readonly opcionesModelo = computed(() => [
    { valor: '', texto: 'Todos los modelos' }, ...this.modelos().map((m) => ({ valor: m, texto: m }))]);
  readonly visibles = computed(() => this.repuestos().filter(r =>
    (!this.categoriaElegida() || (r.categoria ?? 'OTROS') === this.categoriaElegida()) &&
    (!this.marcaElegida() || this.igual(r.marcaVehiculo, this.marcaElegida())) &&
    (!this.modeloElegido() || this.igual(r.modeloVehiculo, this.modeloElegido()))));
  private consulta = 0;
  readonly cargando = signal(true);
  readonly error = signal<string | null>(null);

  constructor() {
    combineLatest([
      this.busqueda.valueChanges.pipe(startWith(''), debounceTime(300)),
      this.soloBajo.valueChanges.pipe(startWith(false)),
    ])
      .pipe(takeUntilDestroyed())
      .subscribe(async ([q, bajo]) => {
        const consulta = ++this.consulta;
        try {
          this.error.set(null);
          const lista = await this.datos.buscarRepuestos(q, bajo);
          if (consulta !== this.consulta) return;
          this.repuestos.set(lista);
          if (!q.trim() && !bajo) this.catalogo.set(lista);
        } catch (err) {
          if (consulta === this.consulta) this.error.set(mensajeError(err));
        } finally {
          if (consulta === this.consulta) this.cargando.set(false);
        }
      });
  }

  ngOnInit() {
    if (this.categoria()) this.categoriaElegida.set(this.categoria()!);
  }

  elegirMarca(marca: string) {
    this.marcaElegida.set(marca);
    this.modeloElegido.set('');
  }

  private igual(a: string | null | undefined, b: string): boolean {
    return (a ?? '').trim().toLocaleLowerCase('es-BO') === b.trim().toLocaleLowerCase('es-BO');
  }

  private opciones(valores: (string | null | undefined)[]): string[] {
    const unicos = new Map<string, string>();
    for (const valor of valores) {
      const texto = valor?.trim();
      if (texto) unicos.set(texto.toLocaleLowerCase('es-BO'), texto);
    }
    return [...unicos.values()].sort((a, b) => a.localeCompare(b, 'es-BO'));
  }
}
