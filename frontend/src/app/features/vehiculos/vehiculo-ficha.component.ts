import { DatePipe, DecimalPipe } from '@angular/common';
import { Component, OnInit, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { DatosService } from '../../core/datos.service';
import { mensajeError } from '../../core/auth.interceptor';
import { ESTADO_INFO } from '../../core/estados';
import { FichaVehiculo, formatoNumero } from '../../core/models';
import { IconoComponent } from '../../layout/icono.component';

/** HU-07: ficha técnica e historial del vehículo. */
@Component({
  selector: 'app-vehiculo-ficha',
  standalone: true,
  imports: [IconoComponent, RouterLink, DecimalPipe, DatePipe],
  template: `
    <div class="pagina">
      @if (error()) {
        <div class="alerta alerta-error">{{ error() }}</div>
      }

      @if (ficha(); as f) {
        <div class="encabezado">
          <div>
            <a routerLink="/vehiculos">← Vehículos</a>
            <h1>{{ f.vehiculo.marca }} {{ f.vehiculo.modelo }}</h1>
          </div>
          <span class="placa" style="font-size: 1.3rem">{{ f.vehiculo.placa }}</span>
        </div>

        <div class="grid-2">
          <section class="card">
            <h2>Ficha técnica</h2>
            <dl class="datos">
              <dt>Año</dt>
              <dd>{{ f.vehiculo.anio ?? '—' }}</dd>
              <dt>Color</dt>
              <dd>{{ f.vehiculo.color || '—' }}</dd>
              <dt>Combustible</dt>
              <dd>{{ f.vehiculo.combustible || '—' }}</dd>
              <dt>Kilometraje</dt>
              <dd>{{ f.vehiculo.kilometraje | number }} km</dd>
              <dt>N.º chasis</dt>
              <dd>{{ f.vehiculo.nroChasis || '—' }}</dd>
            </dl>
            @if (f.vehiculo.observaciones) {
              <p class="item-sub" style="margin-top: 12px">{{ f.vehiculo.observaciones }}</p>
            }
          </section>

          <section class="card">
            <h2>Propietario</h2>
            @if (f.vehiculo.cliente; as c) {
              <dl class="datos">
                <dt>Nombre</dt>
                <dd>
                  <a [routerLink]="['/clientes', c.id]">{{ c.nombre }}</a>
                </dd>
                <dt>Teléfono</dt>
                <dd>
                  <a [href]="'tel:' + c.telefono">{{ c.telefono }}</a>
                </dd>
                <dt>CI / NIT</dt>
                <dd>{{ c.ciNit || '—' }}</dd>
              </dl>
            }
          </section>
        </div>

        <section class="card">
          <h2>Historial de servicios</h2>
          <ul class="lista">
            @for (o of f.historial; track o.id) {
              <li>
                <a class="item" style="box-shadow: none; border: 1px solid var(--borde)" [routerLink]="['/ordenes', o.id]">
                  <div>
                    <div class="item-titulo">{{ numero(o.numero) }} · {{ o.fechaIngreso | date: 'dd/MM/yyyy' }}</div>
                    <div class="item-sub">{{ o.problemaReportado }}</div>
                    @if (o.diagnostico) {
                      <div class="item-sub"><app-icono nombre="personal" /> {{ o.diagnostico }}</div>
                    }
                    <div class="item-sub">
                      {{ o.kilometrajeIngreso | number }} km · {{ o.repuestos?.length ?? 0 }} repuesto(s)
                      @if (o.mecanico) { · {{ o.mecanico.nombre }} }
                    </div>
                  </div>
                  <span [class]="'estado-ot ' + info[o.estado].clase">{{ info[o.estado].texto }}</span>
                </a>
              </li>
            } @empty {
              <li class="vacio">Este vehículo todavía no tiene servicios registrados.</li>
            }
          </ul>
        </section>

        <div class="acciones">
          <a class="btn btn-sec" [routerLink]="['/vehiculos', f.vehiculo.id, 'editar']">Editar vehículo</a>
          <a class="btn" routerLink="/ordenes/nueva" [queryParams]="{ placa: f.vehiculo.placa }">Recibir vehículo</a>
        </div>
      } @else if (!error()) {
        <p class="vacio">Cargando…</p>
      }
    </div>
  `,
  styles: `
    @media (max-width: 640px) {
      :host .card { padding: 8px 12px !important; margin-bottom: 10px !important; }
      :host .grid-2 { gap: 10px !important; }
      :host .card h2 { font-size: 0.88rem !important; margin: 0 0 4px !important; }
      :host .datos { grid-template-columns: 104px minmax(0, 1fr) !important; gap: 2px 8px !important; }
      :host .datos dt { font-size: 0.74rem !important; line-height: 1.6; }
      :host .datos dd { font-size: 0.8rem !important; line-height: 1.5; }
      :host .encabezado { gap: 8px; margin-bottom: 8px !important; }
      :host .encabezado a:not(.btn) { font-size: 0.78rem; }
      :host .encabezado h1 { font-size: 1rem !important; }
      :host .encabezado .placa { font-size: 0.9rem !important; }
      :host .lista { gap: 6px !important; }
      :host .lista .item { padding: 6px 10px !important; gap: 6px; }
      :host .lista .item-titulo { font-size: 0.82rem !important; }
      :host .lista .item-sub { font-size: 0.72rem !important; line-height: 1.35; }
      :host .lista .estado-ot { font-size: 0.62rem !important; padding: 2px 7px !important; white-space: nowrap; }
      :host .acciones { gap: 8px !important; margin-top: 6px; }
      :host .acciones .btn { flex: 1; height: 36px !important; min-height: 36px !important; padding: 0 10px !important; font-size: 0.8rem !important; }
    }
  `,
})
export class VehiculoFichaComponent implements OnInit {
  private readonly datos = inject(DatosService);

  readonly id = input.required<string>();
  readonly info = ESTADO_INFO;
  readonly numero = formatoNumero;
  readonly ficha = signal<FichaVehiculo | null>(null);
  readonly error = signal<string | null>(null);

  ngOnInit() {
    this.datos
      .fichaVehiculo(this.id())
      .then((f) => this.ficha.set(f))
      .catch((err) => this.error.set(mensajeError(err)));
  }
}
