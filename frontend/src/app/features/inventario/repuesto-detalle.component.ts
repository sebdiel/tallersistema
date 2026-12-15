import { DatePipe, DecimalPipe } from '@angular/common';
import { Component, OnInit, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { irAFragmento } from '../../core/whatsapp';
import { DatosService } from '../../core/datos.service';
import { mensajeError } from '../../core/auth.interceptor';
import { AuthService } from '../../core/auth.service';
import { CATEGORIA_TEXTO, MovimientoInventario, Repuesto } from '../../core/models';

const TIPO_TEXTO: Record<MovimientoInventario['tipo'], string> = {
  ENTRADA: 'Entrada',
  SALIDA: 'Salida a OT',
  DEVOLUCION: 'Devolución',
  AJUSTE: 'Ajuste',
};

/** Detalle del repuesto: kardex, reposición y ajuste por conteo físico. */
@Component({
  selector: 'app-repuesto-detalle',
  standalone: true,
  imports: [RouterLink, FormsModule, DatePipe, DecimalPipe],
  template: `
    <div class="pagina">
      @if (error()) {
        <div class="alerta alerta-error">{{ error() }}</div>
      }

      @if (repuesto(); as r) {
        <div class="encabezado">
          <div>
            <a routerLink="/inventario">← Inventario</a>
            <h1>{{ r.nombre }}</h1>
            <div class="item-sub">{{ r.codigo }} @if (r.marca) { · {{ r.marca }} }</div>
          </div>
          @if (auth.tieneRol('ADMIN')) {
            <a class="btn btn-sec" [routerLink]="['/inventario', r.id, 'editar']">Editar</a>
          }
        </div>

        <section class="card">
          <dl class="datos">
            <dt>Marca del repuesto</dt>
            <dd>{{ r.marca || 'Sin especificar' }}</dd>
            <dt>Categoría</dt>
            <dd>{{ categoriaTexto[r.categoria ?? 'OTROS'] ?? r.categoria }}</dd>
            <dt>Marca del vehículo</dt>
            <dd>{{ r.marcaVehiculo || 'Sin especificar' }}</dd>
            <dt>Modelo del vehículo</dt>
            <dd>{{ r.modeloVehiculo || 'Sin especificar' }}</dd>
            <dt>Stock actual</dt>
            <dd [class.stock-bajo]="r.stock <= r.stockMinimo">{{ r.stock | number }} {{ r.unidad.toLowerCase() }}</dd>
            <dt>Stock mínimo</dt>
            <dd>{{ r.stockMinimo | number }}</dd>
            <dt>Precio compra</dt>
            <dd>Bs {{ r.precioCompra | number: '1.2-2' }}</dd>
            <dt>Precio venta</dt>
            <dd>Bs {{ r.precioVenta | number: '1.2-2' }}</dd>
            <dt>Ubicación</dt>
            <dd>{{ r.ubicacion || '—' }}</dd>
          </dl>
        </section>

        @if (auth.tieneRol('ADMIN')) {
          <div class="grid-2">
            <section class="card" id="entrada">
              <h2>Registrar entrada (compra)</h2>
              <div class="fila-mov">
              <div class="campo">
                <label for="cant">Cantidad</label>
                <input id="cant" type="number" min="0.01" inputmode="decimal" [(ngModel)]="entrada.cantidad" />
              </div>
              <div class="campo" style="margin-top: 8px">
                <label for="pc">Nuevo precio de compra (opcional)</label>
                <input id="pc" type="number" min="0" step="0.01" inputmode="decimal" [(ngModel)]="entrada.precioCompra" />
              </div>
              </div>
              <div class="campo" style="margin-top: 8px">
                <label for="me">Nota</label>
                <input id="me" [(ngModel)]="entrada.motivo" placeholder="Proveedor / factura" />
              </div>
              <div class="acciones">
                <button class="btn" [disabled]="procesando() || !(entrada.cantidad > 0)" (click)="registrarEntrada()">Registrar entrada</button>
              </div>
            </section>

            <section class="card">
              <h2>Ajuste por conteo físico</h2>
              <div class="fila-mov angosta">
              <div class="campo">
                <label for="real">Stock contado</label>
                <input id="real" type="number" min="0" inputmode="decimal" [(ngModel)]="ajuste.stockReal" />
              </div>
              <div class="campo" style="margin-top: 8px">
                <label class="req" for="ma">Motivo</label>
                <input id="ma" [(ngModel)]="ajuste.motivo" placeholder="Inventario mensual, pérdida…" />
              </div>
              </div>
              <div class="acciones">
                <button class="btn btn-sec" [disabled]="procesando() || ajuste.stockReal == null || ajuste.motivo.trim().length < 3" (click)="ajustar()">
                  Ajustar stock
                </button>
              </div>
            </section>
          </div>
        }

        <section class="card">
          <h2>Movimientos (kardex)</h2>
          <table class="tabla">
            <thead>
              <tr>
                <th>Fecha</th>
                <th>Tipo</th>
                <th class="num">Cant.</th>
                <th class="num">Saldo</th>
                <th>Detalle</th>
              </tr>
            </thead>
            <tbody>
              @for (m of movimientos(); track m.id) {
                <tr>
                  <td>{{ m.fecha | date: 'dd/MM HH:mm' }}</td>
                  <td>{{ tipoTexto[m.tipo] }}</td>
                  <td class="num">{{ m.cantidad > 0 ? '+' : '' }}{{ m.cantidad | number }}</td>
                  <td class="num">{{ m.stockResultante | number }}</td>
                  <td>
                    @if (m.ordenId) {
                      <a [routerLink]="['/ordenes', m.ordenId]">{{ m.motivo }}</a>
                    } @else {
                      {{ m.motivo }}
                    }
                    <div class="item-sub">{{ m.usuario?.nombre }}</div>
                  </td>
                </tr>
              } @empty {
                <tr><td colspan="5" class="vacio">Sin movimientos.</td></tr>
              }
            </tbody>
          </table>
        </section>
      } @else if (!error()) {
        <p class="vacio">Cargando…</p>
      }
    </div>
  `,
  styles: `
    @media (max-width: 640px) {
      .fila-mov { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px; align-items: end; }
      .fila-mov.angosta { grid-template-columns: 96px 1fr; }
      .card .campo { margin-top: 6px !important; }
      .card input { height: 34px !important; min-height: 34px !important; padding: 0 10px !important; font-size: 0.85rem !important; }
      .card label { font-size: 0.72rem !important; margin-bottom: 2px !important; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; display: block; }
      .card h2 { font-size: 0.88rem !important; margin-bottom: 4px !important; }
      .acciones { margin-top: 8px !important; }
      .acciones .btn { width: 100%; height: 34px !important; min-height: 34px !important; font-size: 0.82rem !important; }
      .grid-2 { gap: 10px !important; }
      .datos { grid-template-columns: 118px minmax(0, 1fr) !important; gap: 2px 8px !important; }
      .datos dt { font-size: 0.72rem !important; white-space: nowrap; line-height: 1.6; }
      .datos dd { font-size: 0.8rem !important; line-height: 1.5; }
      .card { padding: 8px 12px !important; margin-bottom: 10px !important; }
      .encabezado { gap: 8px; margin-bottom: 8px !important; }
      .encabezado a:not(.btn) { font-size: 0.78rem; }
      .encabezado h1 { font-size: 0.98rem !important; }
      .encabezado .item-sub { font-size: 0.68rem !important; }
      .encabezado .btn { height: 30px !important; min-height: 30px !important; padding: 0 10px !important; font-size: 0.75rem !important; }
    }
  `,
})
export class RepuestoDetalleComponent implements OnInit {
  private readonly datos = inject(DatosService);
  readonly auth = inject(AuthService);
  private readonly ruta = inject(ActivatedRoute);

  readonly id = input.required<string>();
  readonly tipoTexto = TIPO_TEXTO;
  readonly categoriaTexto: Partial<Record<string, string>> = CATEGORIA_TEXTO;
  readonly repuesto = signal<Repuesto | null>(null);
  readonly movimientos = signal<MovimientoInventario[]>([]);
  readonly error = signal<string | null>(null);
  readonly procesando = signal(false);

  entrada = { cantidad: 0, precioCompra: null as number | null, motivo: '' };
  ajuste = { stockReal: null as number | null, motivo: '' };

  ngOnInit() {
    this.cargar();
  }

  async cargar() {
    try {
      const d = await this.datos.detalleRepuesto(this.id());
      this.repuesto.set(d.repuesto);
      this.movimientos.set(d.movimientos);
      // Enlace "Registrar entrada" desde Notificaciones.
      irAFragmento(this.ruta.snapshot.fragment);
    } catch (err) {
      this.error.set(mensajeError(err));
    }
  }

  registrarEntrada() {
    const { cantidad, precioCompra, motivo } = this.entrada;
    const r = this.repuesto()!;
    this.ejecutar(
      () =>
        this.datos.registrarEntrada(r, {
          cantidad: Number(cantidad),
          precioCompra: precioCompra != null && (precioCompra as unknown) !== '' ? Number(precioCompra) : null,
          motivo,
        }),
      () => (this.entrada = { cantidad: 0, precioCompra: null, motivo: '' }),
    );
  }

  ajustar() {
    const r = this.repuesto()!;
    this.ejecutar(
      () => this.datos.ajustarStock(r, { stockReal: Number(this.ajuste.stockReal), motivo: this.ajuste.motivo }),
      () => (this.ajuste = { stockReal: null, motivo: '' }),
    );
  }

  private async ejecutar(accion: () => Promise<void>, limpiar: () => void) {
    this.procesando.set(true);
    this.error.set(null);
    try {
      await accion();
      limpiar();
      await this.cargar();
    } catch (err) {
      this.error.set(mensajeError(err));
    } finally {
      this.procesando.set(false);
    }
  }
}
