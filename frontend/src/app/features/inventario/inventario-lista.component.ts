import { DecimalPipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { combineLatest, debounceTime, startWith } from 'rxjs';
import { mensajeError } from '../../core/auth.interceptor';
import { AuthService } from '../../core/auth.service';
import { DatosService } from '../../core/datos.service';
import { Repuesto } from '../../core/models';

/** HU-12 / HU-14: inventario de repuestos con alerta de stock bajo. */
@Component({
  selector: 'app-inventario-lista',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink, DecimalPipe],
  template: `
    <div class="pagina">
      <div class="encabezado">
        <h1>Inventario</h1>
        @if (auth.tieneRol('ADMIN')) {
          <a class="btn" routerLink="/inventario/nuevo">+ Nuevo repuesto</a>
        }
      </div>

      <input class="buscador" type="search" aria-label="Buscar repuestos" placeholder="Buscar por nombre, código, marca o modelo…" [formControl]="busqueda" />
      <div class="grid-2" style="margin-top: 12px">
        <div class="campo">
          <label for="filtro-marca">Marca del vehículo</label>
          <select id="filtro-marca" [value]="marcaElegida()" (change)="elegirMarca($any($event.target).value)">
            <option value="">Todas las marcas</option>
            @for (marca of marcas(); track marca) { <option [value]="marca">{{ marca }}</option> }
          </select>
        </div>
        <div class="campo">
          <label for="filtro-modelo">Modelo del vehículo</label>
          <select id="filtro-modelo" [value]="modeloElegido()" (change)="modeloElegido.set($any($event.target).value)">
            <option value="">Todos los modelos</option>
            @for (modelo of modelos(); track modelo) { <option [value]="modelo">{{ modelo }}</option> }
          </select>
        </div>
      </div>
      <label style="display: flex; gap: 8px; align-items: center; margin: 12px 0">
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
                  {{ r.codigo }}
                  @if (r.marca) { · {{ r.marca }} }
                  @if (r.ubicacion) { · 📍 {{ r.ubicacion }} }
                </div>
                @if (r.marcaVehiculo || r.modeloVehiculo) {
                  <div class="item-sub">Vehículo: {{ r.marcaVehiculo }} {{ r.modeloVehiculo }}</div>
                }
              </div>
              <div style="text-align: right">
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
})
export class InventarioListaComponent {
  private readonly datos = inject(DatosService);
  readonly auth = inject(AuthService);

  readonly busqueda = new FormControl('', { nonNullable: true });
  readonly soloBajo = new FormControl(false, { nonNullable: true });
  readonly repuestos = signal<Repuesto[]>([]);
  private readonly catalogo = signal<Repuesto[]>([]);
  readonly marcaElegida = signal('');
  readonly modeloElegido = signal('');
  readonly marcas = computed(() => this.opciones(this.catalogo().map(r => r.marcaVehiculo)));
  readonly modelos = computed(() => this.opciones(this.catalogo()
    .filter(r => !this.marcaElegida() || this.igual(r.marcaVehiculo, this.marcaElegida()))
    .map(r => r.modeloVehiculo)));
  readonly visibles = computed(() => this.repuestos().filter(r =>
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
