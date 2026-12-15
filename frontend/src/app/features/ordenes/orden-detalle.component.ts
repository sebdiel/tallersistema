import { IconoComponent } from '../../layout/icono.component';
import { SelectorComponent } from '../../shared/selector.component';
import { DatePipe, DecimalPipe } from '@angular/common';
import { Component, ElementRef, OnInit, computed, effect, inject, input, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { enlaceWhatsAppListo, irAFragmento } from '../../core/whatsapp';
import { mensajeError } from '../../core/auth.interceptor';
import { AuthService } from '../../core/auth.service';
import { DatosService } from '../../core/datos.service';
import { campoDelError } from '../../core/campo-error';
import { calcularTotales } from '../../core/costos';
import {
  ACCION_ESTADO,
  ESTADOS_ABIERTOS,
  ESTADOS_CON_REPUESTOS,
  ESTADO_INFO,
  TRANSICIONES,
} from '../../core/estados';
import {
  EstadoOrden,
  METODOS_PAGO,
  ManoObra,
  MetodoPago,
  OrdenRepuesto,
  OrdenTrabajo,
  Pago,
  Persona,
  Repuesto,
  RepuestoExterno,
  RepuestoSugerido,
  Servicio,
  formatoNumero,
} from '../../core/models';

/** HU-10, HU-11, HU-13: seguimiento completo de la orden de trabajo. */
@Component({
  selector: 'app-orden-detalle',
  standalone: true,
  imports: [IconoComponent, RouterLink, FormsModule, DatePipe, DecimalPipe, SelectorComponent],
  templateUrl: './orden-detalle.component.html',
  styles: `
    .detalle-presupuesto { border: 1px solid var(--borde); border-radius: 14px; margin-bottom: 20px; background: var(--superficie); }
    .detalle-presupuesto > summary { padding: 16px 18px; cursor: pointer; font-weight: 600; }
    .detalle-presupuesto > summary span { margin-left: 10px; font-weight: 400; }
    .detalle-contenido { padding: 0 12px 12px; }
    .detalle-contenido .card { margin-top: 12px; margin-bottom: 0; }
    .aviso-compacto { margin: 14px 0; border-radius: 8px; background: #25a85a0a; }
    .aviso-compacto > summary { padding: 10px 14px; cursor: pointer; font-weight: 600; }
    .aviso-contenido { padding: 0 14px 14px; }
    summary:focus-visible { outline: 2px solid var(--primario); outline-offset: 2px; }
    .cab-seccion .fotos-boton { min-height: 32px; padding: 4px 10px; font-size: .8rem;
      display: inline-flex; align-items: center; gap: 6px; border-radius: 8px; }
    .fotos-cantidad { padding: 1px 6px; border-radius: 999px; background: var(--superficie-2); font-weight: 700; }
    .galeria-fotos { width: min(900px, calc(100% - 24px)); max-height: 92dvh; padding: 0;
      border: 1px solid var(--borde); border-radius: 18px; background: var(--superficie); color: var(--texto);
      box-shadow: 0 24px 80px #0008; }
    .galeria-fotos::backdrop { background: #000b; backdrop-filter: blur(4px); }
    .galeria-contenido { padding: 18px; }
    .galeria-imagen { display: block; width: 100%; height: min(60dvh, 600px); object-fit: contain; border-radius: 10px; background: #000; }
    .galeria-controles { display: flex; align-items: center; justify-content: center; gap: 24px; margin-top: 14px; }
    .galeria-controles button { font-size: 24px; min-width: 44px; }
    .aviso-whatsapp { border-left: 4px solid #25a85a; }
    .boton-whatsapp { background: #16753d; color: #fff; margin-top: 10px; }
    .boton-whatsapp:hover { background: #105c30; color: #fff; }
    .btn-icono { display: inline-flex; align-items: center; justify-content: center; width: 34px; height: 34px;
      margin-left: 4px; border-radius: 8px; border: 1px solid var(--borde); background: transparent;
      color: var(--texto-suave); font-size: 1.05rem; cursor: pointer; transition: all 0.15s; }
    .btn-icono:hover:not(:disabled) { color: #f5b301; border-color: #f5b301; background: #f5b30114; }
    .btn-icono.peligro:hover:not(:disabled) { color: #ef4444; border-color: #ef4444; background: #ef444414; }
    .btn-icono:disabled { opacity: 0.4; cursor: default; }
    td.num:has(.btn-icono) { white-space: nowrap; }
    .fecha-entrega { width: auto; min-height: 34px; padding: 2px 8px; }
    .atrasada { display: inline-block; margin-left: 8px; padding: 2px 8px; border-radius: 999px;
      background: #ef444422; color: #ef4444; font-size: 0.75rem; font-weight: 700; }
    .sugeridos { margin-top: 12px; padding: 10px 12px; border: 1px dashed #f5b301; border-radius: 10px; background: #f5b3010d; }
    .sugerido { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-top: 8px; }
    .rep-libre { margin-top: 10px; padding: 10px 12px; border: 1px dashed #f5b301; border-radius: 10px; background: #f5b3010d; }
    .rep-libre-fila { display: flex; flex-wrap: wrap; align-items: flex-end; gap: 10px; margin-top: 8px; }
    .rep-libre-fila label { display: flex; flex-direction: column; gap: 4px; font-size: 0.8rem; color: var(--texto-suave); }
    .rep-libre-fila input { width: 130px; }
    .cab-seccion { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; margin-bottom: 8px; }
    .cab-seccion h2 { margin: 0; }
    .cab-botones { display: flex; gap: 8px; flex-wrap: wrap; }
    .cab-botones .btn { min-height: 36px; padding: 0 14px; display: inline-flex; align-items: center; gap: 6px; }
    .modal-velo { position: fixed; inset: 0; z-index: 1000; display: flex; align-items: center; justify-content: center;
      padding: 16px; background: rgba(0, 0, 0, 0.6); }
    .modal-form { width: 100%; max-width: 640px; max-height: 90vh; overflow-y: auto; padding: 22px; border-radius: 16px;
      background: var(--superficie); color: var(--texto); border-top: 5px solid #f5b301; box-shadow: 0 20px 50px rgba(0, 0, 0, 0.5); }
    .modal-form-cab { display: flex; align-items: center; justify-content: space-between; margin-bottom: 12px; }
    .modal-form-cab h2 { margin: 0; display: flex; align-items: center; gap: 8px; }
    .cerrar { display: inline-flex; padding: 6px; border: none; border-radius: 8px; background: transparent;
      color: var(--texto-suave); font-size: 1.2rem; cursor: pointer; }
    .cerrar:hover { color: var(--texto); background: #ffffff12; }
    .sugerencias { margin-top: 6px; padding: 4px 6px 6px; border: 1px solid #f5b301; border-radius: 12px; max-height: 240px; overflow-y: auto; }
    .sug { display: flex; align-items: center; gap: 8px; width: 100%; margin-top: 6px; padding: 10px 12px; border: 1px solid var(--borde);
      border-radius: 10px; background: transparent; color: var(--texto); font: inherit; text-align: left; cursor: pointer; }
    .sug:hover { border-color: #f5b301; background: #f5b30110; }
    .sug-nombre { flex: 1; font-weight: 600; }
    .pill.precio { padding: 2px 10px; border-radius: 999px; font-size: 0.75rem; font-weight: 600; background: #16a34a26; color: #4ade80; }
    .editor { margin-top: 12px; padding: 12px; border: 1px dashed #f5b301; border-radius: 10px; }
    .cambio { color: #f5b301; }
    .diferencia { color: #16a34a; }
    .diferencia.sube { color: #d97706; }
    .origen { display: inline-block; padding: 2px 8px; border-radius: 999px; font-size: 0.72rem; font-weight: 600; }
    .origen.cliente { background: #2563eb22; color: #60a5fa; }
    .origen.taller { background: #f5b30122; color: #f5b301; }
    .pasos { display: flex; gap: 4px; margin-bottom: 16px; overflow-x: auto; }
    .paso { flex: 1; min-width: 90px; text-align: center; font-size: 0.8rem; color: var(--texto-suave);
      padding-top: 8px; border-top: 4px solid var(--borde); }
    .paso.hecho { border-top-color: #a37a00; color: var(--texto); }
    .paso.actual { border-top-color: #f5b301; color: #f5b301; font-weight: 700; }
    .paso b { display: block; font-size: 0.95rem; }
    /* Celular: detalle de la orden compacto. */
    @media (max-width: 640px) {
      .pasos { gap: 2px; margin-bottom: 10px; }
      .paso { min-width: 0; font-size: 0.6rem; padding-top: 5px; line-height: 1.15; }
      .paso b { font-size: 0.8rem; }
      :host .card { padding: 10px 12px; margin-bottom: 10px; }
      :host .card h2 { margin-bottom: 6px; }
      :host .datos { grid-template-columns: 96px minmax(0, 1fr); gap: 4px 8px; }
      :host .datos dt { font-size: 0.62rem; letter-spacing: 0.02em; padding-top: 2px; }
      :host .datos dd { font-size: 0.85rem; }
      :host .datos input[type='date'] { min-height: 32px; padding: 2px 8px; font-size: 0.85rem; }
      :host .card .btn { min-height: 36px; padding: 0 12px; font-size: 0.82rem; }
      :host .card h2 { font-size: 0.92rem; }
      :host label { font-size: 0.78rem; margin-bottom: 3px; }
      :host select, :host input:not([type='checkbox']):not([type='radio']) { min-height: 36px !important; height: 36px; padding: 2px 10px !important; }
      textarea { min-height: 56px !important; height: 56px; padding: 6px 10px !important; }
      :host .grid-2 { gap: 10px !important; }
      :host section.card, :host .card { margin-top: 0; margin-bottom: 10px !important; }
      .detalle-presupuesto > summary { padding: 9px 12px; font-size: 0.85rem; }
      .detalle-presupuesto > summary span { font-size: 0.72rem; }
      .descuento input { width: 70px; }
      .descuento button { min-height: 32px; padding: 0 10px; font-size: 0.78rem; }
      :host .linea-tiempo li { padding-bottom: 8px; }
      :host .linea-tiempo strong { font-size: 0.85rem; }
      :host .linea-tiempo .item-sub { font-size: 0.7rem; }
      :host .tabla { font-size: 0.8rem; }
      .cab-botones .btn { min-height: 32px; padding: 0 10px; font-size: 0.78rem; }
      /* Encabezado de la orden */
      :host .encabezado { align-items: flex-start; gap: 8px; margin-bottom: 8px; }
      :host .encabezado > div > a { font-size: 0.8rem; }
      :host .cabecera-ot { gap: 5px; }
      :host .cabecera-ot h1 { font-size: 1.05rem; }
      :host .cabecera-ot .placa { font-size: 0.7rem; padding: 1px 6px; }
      :host .cabecera-ot .estado-ot { font-size: 0.65rem; padding: 1px 7px; }
      :host .encabezado > .btn { min-height: 32px; padding: 0 10px; font-size: 0.75rem; }
      /* Siguiente paso */
      :host .acciones-estado { gap: 6px; }
      :host .acciones-estado .btn { min-height: 34px; padding: 0 10px; font-size: 0.78rem; }
      /* Textos de solo lectura y totales */
      :host .card p, :host .card .valor { font-size: 0.85rem; }
      :host .datos dd.num, :host .datos .num { font-size: 0.82rem; }
      .descuento input { height: 30px !important; min-height: 30px !important; }
      .aviso-compacto > summary { padding: 7px 10px; font-size: 0.82rem; }
      :host .card input.buscador, :host .card select.buscador, :host .card input:not([type='checkbox']):not([type='radio']), :host .card select { height: 36px !important; min-height: 36px !important; }
      /* Un solo tamaño de letra en toda la orden */
      :host .card, :host .card dd, :host .card p, :host .card select, :host .card input, :host .card textarea,
      :host .card .btn, :host .card label, :host .detalle-presupuesto > summary, :host .aviso-compacto > summary { font-size: 0.85rem !important; }
      :host .datos dt { font-family: inherit; text-transform: none; letter-spacing: 0; font-size: 0.85rem !important; color: var(--texto-suave); }
      :host .datos { grid-template-columns: 104px minmax(0, 1fr); gap: 5px 10px; }
      :host .card .item-sub, :host .linea-tiempo .item-sub { font-size: 0.75rem !important; }
      /* Ventanas emergentes (agregar/editar repuestos, servicios…) */
      .modal-form { padding: 14px; border-radius: 14px; }
      .modal-form-cab h2 { font-size: 0.95rem; }
      .modal-form input, .modal-form select, .modal-form textarea, .modal-form .btn, .modal-form label { font-size: 0.85rem !important; }
      .modal-form input, .modal-form select, .modal-form .btn { height: 36px !important; min-height: 36px !important; padding-top: 2px; padding-bottom: 2px; }
      .modal-form .agregar { display: grid !important; grid-template-columns: 1fr auto; gap: 8px; align-items: end; }
      .modal-form .agregar .campo:first-child { grid-column: 1 / -1; }
      .modal-form .agregar select { width: 100%; }
      .modal-form { padding: 10px 12px !important; }
      .modal-form-cab { margin-bottom: 6px !important; }
      .modal-form-cab h2 { font-size: 0.88rem !important; margin: 0; }
      .modal-form .cerrar { width: 28px; height: 28px; }
      .modal-form input, .modal-form select, .modal-form .btn { height: 32px !important; min-height: 32px !important; }
      .modal-form .buscador { margin-bottom: 6px !important; }
      .modal-form label { font-size: 0.7rem !important; margin-bottom: 2px !important; }
      .modal-form .agregar { gap: 6px !important; grid-template-columns: 90px 1fr !important; }
      .modal-form .agregar .btn { width: 100%; }
      .modal-form .item-sub { display: none !important; }
      .modal-form .sugerencias .item-sub, .modal-form .vacio { display: block !important; font-size: 0.7rem !important; }
      .modal-form input.buscador, .modal-form .campo input, .modal-form .campo select { height: 32px !important; min-height: 32px !important; font-size: 0.85rem !important; padding: 0 10px !important; }
      .modal-form > .btn, .modal-form button.btn { height: 34px !important; min-height: 34px !important; }
      .modal-form label { margin-top: 2px; }
      .modal-form .campo { margin-bottom: 6px !important; }
      .modal-form .grid-2 { gap: 6px !important; }
      .modal-form .sugerencias { padding: 4px !important; gap: 4px !important; border-radius: 10px; margin-bottom: 6px !important; max-height: 150px; overflow-y: auto; }
      .modal-form .sug { padding: 6px 8px !important; border-radius: 8px; min-height: 0 !important; }
      .modal-form .sug-nombre { font-size: 0.82rem !important; }
      .modal-form .pill { font-size: 0.68rem !important; padding: 1px 6px !important; }
      .modal-form > .btn, .modal-form .acciones .btn { margin-top: 4px; }
      /* Tablas de repuestos y servicios */
      :host .card .tabla { display: table !important; width: 100% !important; min-width: 0 !important; overflow: visible !important; font-size: 0.78rem !important; }
      :host .card .tabla th { font-size: 0.58rem !important; padding: 4px 3px !important; letter-spacing: 0; white-space: nowrap; }
      :host .card .tabla td { padding: 5px 3px !important; font-size: 0.78rem !important; line-height: 1.25; vertical-align: top; }
      :host .card .tabla td.num { white-space: nowrap; }
      :host .card .tabla .item-sub { font-size: 0.65rem !important; }
      :host .card .tabla tfoot td, :host .card .tabla tr:last-child th { font-size: 0.62rem !important; }
      .btn-icono { width: 26px !important; height: 26px !important; min-height: 26px !important; font-size: 0.8rem; padding: 0 !important; }
      :host .card td.num .btn-icono + .btn-icono { margin-left: 2px; }
      .detalle-contenido .card { padding: 8px 10px !important; }
      .cab-seccion { margin-bottom: 4px; gap: 6px; }
      .cab-seccion h2 { font-size: 0.85rem !important; }
      :host .card h2[style] { margin-top: 10px !important; }
      :host .card p.item-sub[style] { margin-top: 8px !important; }
    }
    .cabecera-ot {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
    }
    .acciones-estado {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }
    .agregar {
      display: grid;
      grid-template-columns: 1fr 90px auto;
      gap: 8px;
      align-items: end;
    }
    textarea {
      width: 100%;
    }
    .descuento {
      display: inline-flex;
      flex-wrap: wrap;
      justify-content: flex-end;
      gap: 6px;
      align-items: center;
    }
    .descuento input {
      width: 80px;
      min-height: 36px;
      padding: 4px 8px;
      border: 1px solid var(--borde);
      border-radius: 6px;
      font: inherit;
    }
    .descuento button {
      min-height: 34px;
      padding: 0 10px;
    }
  `,
})
export class OrdenDetalleComponent implements OnInit {
  private readonly datos = inject(DatosService);
  readonly auth = inject(AuthService);

  readonly id = input.required<string>();

  readonly info = ESTADO_INFO;
  readonly accionTexto = ACCION_ESTADO;
  readonly numero = formatoNumero;

  readonly orden = signal<OrdenTrabajo | null>(null);
  readonly enlaceWhatsApp = computed(() => {
    const o = this.orden();
    if (!o || o.estado !== 'TERMINADO') return null;
    return enlaceWhatsAppListo(o, this.auth.usuario()?.taller?.nombre);
  });
  private readonly ruta = inject(ActivatedRoute);
  readonly personal = signal<Persona[]>([]);
  readonly repuestos = signal<Repuesto[]>([]);
  readonly opcionesMecanico = computed(() => [
    { valor: '', texto: 'Sin asignar' },
    ...this.personal().map((p) => ({ valor: p.id, texto: p.nombre })),
  ]);
  readonly opcionesRepuesto = computed(() =>
    this.repuestos().map((r) => ({
      valor: r.id,
      texto: `${r.nombre} (${r.codigo})`,
      detalle: [[r.marcaVehiculo, r.modeloVehiculo].filter(Boolean).join(' '), r.stock > 0 ? `Stock: ${r.stock}` : 'Sin stock']
        .filter(Boolean)
        .join(' · '),
      deshabilitada: r.stock <= 0,
    })),
  );
  readonly servicios = signal<Servicio[]>([]);
  readonly metodos = METODOS_PAGO;
  readonly error = signal<string | null>(null);
  /** Parte de la orden que se marca en rojo según el aviso. */
  readonly campoError = computed(() => campoDelError(this.error()));
  private readonly detalle = viewChild<ElementRef<HTMLDetailsElement>>('detalle');
  /** Los repuestos están en un bloque plegado: se abre para que se vea la marca. */
  private readonly abrirDetalle = effect(() => {
    const detalle = this.detalle();
    if (this.campoError() === 'repuestos' && detalle) detalle.nativeElement.open = true;
  });
  readonly aviso = signal<string | null>(null);
  readonly procesando = signal(false);
  readonly fotoActual = signal(0);

  moverFoto(direccion: number) {
    const cantidad = this.orden()?.fotosRecepcion?.length ?? 0;
    if (cantidad) this.fotoActual.update(i => (i + direccion + cantidad) % cantidad);
  }

  /** Transición que requiere comentario (cancelar / reabrir) a la espera de confirmar. */
  readonly confirmando = signal<EstadoOrden | null>(null);
  comentario = '';
  diagnostico = '';
  repuestoId = '';
  cantidad = 1;
  filtroRepuesto = '';
  /** Ventana emergente abierta para agregar costos. */
  readonly modal = signal<'rep' | 'ext' | 'mo' | null>(null);
  libre = { precio: null as number | null, cantidad: 1 };
  // Iteración 3
  mo = { servicioId: '', descripcion: '', monto: null as number | null };
  ext = { descripcion: '', cantidad: 1, origen: 'CLIENTE' as 'CLIENTE' | 'TALLER', costo: null as number | null, precio: null as number | null };
  descuento: number | null = null;
  pago = { monto: null as number | null, metodo: 'EFECTIVO' as MetodoPago, referencia: '' };
  readonly anulando = signal<Pago | null>(null);
  /** RN-29: línea de costo que se está corrigiendo. */
  readonly editando = signal<{ tipo: 'ext' | 'mo' | 'rep'; id: string; delCliente: boolean } | null>(null);
  ed = { descripcion: '', cantidad: 1, precio: 0, costo: null as number | null, motivo: '' };
  motivoAnulacion = '';

  readonly siguientes = computed(() => {
    const o = this.orden();
    if (o?.tipoAtencion === 'DIRECTO' && o.estado === 'RECIBIDO') return ['EN_REPARACION', 'CANCELADO'] as EstadoOrden[];
    return o ? TRANSICIONES[o.estado] : [];
  });
  readonly editable = computed(() => {
    const e = this.orden()?.estado;
    return e === 'RECIBIDO' || (!!e && ESTADOS_CON_REPUESTOS.includes(e));
  });
  readonly conRepuestos = computed(() => {
    const e = this.orden()?.estado;
    return !!e && ESTADOS_CON_REPUESTOS.includes(e);
  });
  readonly totales = computed(() => {
    const o = this.orden();
    return o ? (o.totales ?? calcularTotales(o)) : null;
  });
  readonly costosEditables = computed(() => {
    const e = this.orden()?.estado;
    return !!e && ESTADOS_ABIERTOS.includes(e);
  });

  /** La página muestra solo lo que corresponde al paso actual de la orden. */
  readonly estadosPasos = computed<EstadoOrden[]>(() => this.orden()?.tipoAtencion === 'DIRECTO' && this.orden()?.estado !== 'EN_DIAGNOSTICO'
    ? ['RECIBIDO', 'EN_REPARACION', 'TERMINADO', 'ENTREGADO']
    : ['RECIBIDO', 'EN_DIAGNOSTICO', 'EN_REPARACION', 'TERMINADO', 'ENTREGADO']);
  readonly pasos = computed(() => this.estadosPasos().map(e => ESTADO_INFO[e].texto));
  readonly pasoActual = computed(() =>
    this.estadosPasos().indexOf(this.orden()?.estado as EstadoOrden),
  );
  /** Diagnóstico, repuestos y mano de obra: se trabajan en diagnóstico y reparación. */
  readonly enTrabajo = computed(() => ['EN_DIAGNOSTICO', 'EN_REPARACION'].includes(this.orden()?.estado ?? ''));
  /** En diagnóstico se arma el precio: sin cobros (salvo que ya existan pagos). */
  readonly presupuestando = computed(() => this.orden()?.estado === 'EN_DIAGNOSTICO' && !this.orden()?.pagos?.length);
  /** Ya pasó la etapa de trabajo (terminado, entregado o cancelado con costos). */
  readonly despuesTrabajo = computed(() => !this.enTrabajo() && this.orden()?.estado !== 'RECIBIDO');
  repuestoElegido() {
    return this.repuestos().find((r) => r.id === this.repuestoId);
  }

  async ngOnInit() {
    try {
      this.mostrar(await this.datos.obtenerOrden(this.id()));
      // Enlaces desde Notificaciones: #pagos, #entrega.
      irAFragmento(this.ruta.snapshot.fragment);
      this.personal.set(await this.datos.personal());
      this.repuestos.set(await this.datos.buscarRepuestos());
      this.servicios.set(await this.datos.servicios());
    } catch (err) {
      this.error.set(mensajeError(err));
    }
  }

  // ---------------------------------------------------------------- acciones

  /** Reabrir una orden terminada requiere indicar el motivo. */
  esRetroceso(destino: EstadoOrden) {
    const e = this.orden()?.estado;
    return e === 'TERMINADO' && destino === 'EN_REPARACION';
  }

  cambiarEstado(destino: EstadoOrden) {
    const o = this.orden()!;
    const requiereMotivo =
      destino === 'CANCELADO' ||
      this.esRetroceso(destino) ||
      // RN-18: entregar a crédito (solo admin) exige comentario.
      (destino === 'ENTREGADO' && (this.totales()?.saldo ?? 0) > 0 && this.auth.tieneRol('ADMIN'));
    if (requiereMotivo && this.confirmando() !== destino) {
      this.confirmando.set(destino);
      this.comentario = '';
      return;
    }
    this.ejecutar(() => this.datos.cambiarEstado(o, destino, this.comentario || null)).then(() => {
      // Si falta el motivo, el campo queda abierto para completarlo.
      if (this.campoError() !== 'motivo') this.confirmando.set(null);
    });
  }

  guardarDiagnostico() {
    this.ejecutar(() =>
      this.datos.actualizarOrden(this.orden()!, { diagnostico: this.diagnostico.trim() || null }),
    );
  }

  marcarSinRepuestos(valor: boolean) {
    this.ejecutar(() => this.datos.actualizarOrden(this.orden()!, { sinRepuestos: valor }));
  }

  asignar(mecanicoId: string) {
    this.ejecutar(() => this.datos.asignarMecanico(this.orden()!, mecanicoId || null));
  }

  abrir(m: 'rep' | 'ext' | 'mo') {
    this.error.set(null);
    this.modal.set(m);
  }

  async agregarRepuesto() {
    if (!this.repuestoId) return this.error.set('Seleccione un repuesto');
    await this.ejecutar(() =>
      this.datos.agregarRepuesto(this.orden()!, this.repuestoId, Number(this.cantidad)),
    );
    if (!this.error()) {
      this.repuestoId = '';
      this.cantidad = 1;
      this.modal.set(null);
    }
  }

  quitar(linea: OrdenRepuesto) {
    if (!confirm(`¿Quitar ${linea.repuesto?.nombre}? Volverá al inventario.`)) return;
    this.ejecutar(() => this.datos.quitarRepuesto(this.orden()!, linea));
  }

  /** RN-28: repuesto que no está en el inventario; queda como repuesto externo del taller. */
  async agregarRepuestoLibre() {
    await this.ejecutar(() =>
      this.datos.agregarRepuestoExterno(this.orden()!, {
        descripcion: this.filtroRepuesto.trim(),
        cantidad: Number(this.libre.cantidad) || 1,
        origen: 'TALLER',
        precioUnitario: Number(this.libre.precio),
      }),
    );
    if (!this.error()) {
      this.filtroRepuesto = '';
      this.libre = { precio: null, cantidad: 1 };
      this.modal.set(null);
      this.filtrarRepuestos();
    }
  }

  async filtrarRepuestos() {
    this.repuestos.set(await this.datos.buscarRepuestos(this.filtroRepuesto));
  }

  // ------------------------------------------------------ costos y pagos

  elegirServicio(id: string) {
    const s = this.servicios().find((x) => x.id === id);
    this.mo = { servicioId: id, descripcion: s?.nombre ?? '', monto: s?.precio ?? null };
  }

  cambiarNombreServicio() {
    // Al escribir un trabajo distinto, no reutilizar el precio del servicio anterior.
    if (this.mo.servicioId) this.mo.monto = null;
    this.mo.servicioId = '';
  }

  /** Servicios del catálogo que coinciden con lo escrito en la mano de obra. */
  serviciosQueCoinciden() {
    const t = this.mo.descripcion.trim().toLowerCase();
    return this.servicios().filter((x) => x.nombre.toLowerCase().includes(t)).slice(0, 6);
  }

  async agregarManoObra() {
    await this.ejecutar(() =>
      this.datos.agregarManoObra(this.orden()!, {
        servicioId: this.mo.servicioId || null,
        descripcion: this.mo.descripcion,
        monto: Number(this.mo.monto),
      }),
    );
    if (!this.error()) {
      this.mo = { servicioId: '', descripcion: '', monto: null };
      this.modal.set(null);
    }
  }

  quitarManoObra(linea: ManoObra) {
    if (!confirm(`¿Quitar "${linea.descripcion}"?`)) return;
    this.ejecutar(() => this.datos.quitarManoObra(this.orden()!, linea));
  }

  async agregarExterno() {
    await this.ejecutar(() =>
      this.datos.agregarRepuestoExterno(this.orden()!, {
        descripcion: this.ext.descripcion,
        cantidad: Number(this.ext.cantidad),
        origen: this.ext.origen,
        costoUnitario: this.ext.costo == null ? null : Number(this.ext.costo),
        precioUnitario: this.ext.precio == null ? null : Number(this.ext.precio),
      }),
    );
    if (!this.error()) {
      this.ext = { descripcion: '', cantidad: 1, origen: this.ext.origen, costo: null, precio: null };
      this.modal.set(null);
    }
  }

  quitarExterno(linea: RepuestoExterno) {
    if (!confirm(`¿Quitar "${linea.descripcion}"?`)) return;
    this.ejecutar(() => this.datos.quitarRepuestoExterno(this.orden()!, linea));
  }

  /** Después de aprobado el presupuesto, cambiar un precio exige explicar por qué. */
  readonly pideMotivo = computed(() => this.orden()?.presupuestoAprobado != null);

  editarExterno(l: RepuestoExterno) {
    this.editando.set({ tipo: 'ext', id: l.id, delCliente: l.origen === 'CLIENTE' });
    this.ed = { descripcion: l.descripcion, cantidad: l.cantidad, precio: l.precioUnitario, costo: l.costoUnitario, motivo: '' };
  }

  editarRepuesto(l: OrdenRepuesto) {
    this.editando.set({ tipo: 'rep', id: l.id, delCliente: false });
    this.ed = { descripcion: l.repuesto?.nombre ?? '', cantidad: l.cantidad, precio: l.precioUnitario, costo: null, motivo: '' };
  }

  editarMano(l: ManoObra) {
    this.editando.set({ tipo: 'mo', id: l.id, delCliente: false });
    this.ed = { descripcion: l.descripcion, cantidad: 1, precio: l.monto, costo: null, motivo: '' };
  }

  async guardarEdicion() {
    const e = this.editando()!;
    const o = this.orden()!;
    // En repuestos del inventario el motivo es opcional.
    if (e.tipo !== 'rep' && this.pideMotivo() && this.ed.motivo.trim().length < 3) {
      return this.error.set('Explique por qué cambia el precio (el cliente ya aprobó el presupuesto)');
    }
    const motivo = this.ed.motivo.trim() || null;
    await this.ejecutar(() => {
      if (e.tipo === 'rep') {
        const linea = o.repuestos!.find((l) => l.id === e.id)!;
        return this.datos.editarRepuesto(o, linea, {
          cantidad: Number(this.ed.cantidad),
          precioUnitario: Number(this.ed.precio),
          motivo,
        });
      }
      if (e.tipo === 'ext') {
        const linea = o.externos!.find((l) => l.id === e.id)!;
        return this.datos.editarRepuestoExterno(o, linea, {
          cantidad: Number(this.ed.cantidad),
          precioUnitario: Number(this.ed.precio),
          costoUnitario: this.ed.costo == null || String(this.ed.costo) === '' ? null : Number(this.ed.costo),
          motivo,
        });
      }
      const linea = o.manoObra!.find((l) => l.id === e.id)!;
      return this.datos.editarManoObra(o, linea, { descripcion: this.ed.descripcion, monto: Number(this.ed.precio), motivo });
    });
    if (!this.error()) this.editando.set(null);
  }

  /** RN-26: la fecha acordada ya pasó y el vehículo no se entregó. */
  readonly atrasada = computed(() => {
    const o = this.orden();
    if (!o?.fechaEntregaEstimada || !ESTADOS_ABIERTOS.includes(o.estado)) return false;
    const d = new Date();
    const hoy = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    return o.fechaEntregaEstimada < hoy;
  });

  cambiarEntrega(fecha: string) {
    this.ejecutar(() => this.datos.actualizarOrden(this.orden()!, { fechaEntregaEstimada: fecha || null }));
  }

  /** RN-33: repuestos elegidos al recibir que todavía no se cargaron. */
  readonly sugeridosPendientes = computed(() => {
    const o = this.orden();
    const cargados = new Set((o?.repuestos ?? []).map((l) => l.repuestoId));
    return (o?.repuestosSugeridos ?? []).filter((s) => !cargados.has(s.repuestoId));
  });

  agregarSugerido(s: RepuestoSugerido) {
    this.ejecutar(() => this.datos.agregarRepuesto(this.orden()!, s.repuestoId, s.cantidad));
  }

  aplicarDescuento() {
    this.ejecutar(() => this.datos.aplicarDescuento(this.orden()!, Number(this.descuento ?? 0)));
  }

  async registrarPago() {
    await this.ejecutar(() =>
      this.datos.registrarPago(this.orden()!, {
        monto: Number(this.pago.monto),
        metodo: this.pago.metodo,
        referencia: this.pago.referencia,
      }),
    );
    if (!this.error()) this.pago = { monto: null, metodo: 'EFECTIVO', referencia: '' };
  }

  async confirmarAnulacion() {
    await this.ejecutar(() =>
      this.datos.anularPago(this.orden()!, this.anulando()!, this.motivoAnulacion),
    );
    if (!this.error()) {
      this.anulando.set(null);
      this.motivoAnulacion = '';
    }
  }

  // ---------------------------------------------------------------- auxiliares

  private async ejecutar(accion: () => Promise<OrdenTrabajo>) {
    this.procesando.set(true);
    this.error.set(null);
    this.aviso.set(null);
    try {
      const orden = await accion();
      this.mostrar(orden);
      if (orden._pendiente) {
        this.aviso.set('Guardado en el dispositivo. Se enviará al servidor cuando haya conexión.');
      }
      // Stock actualizado para el selector de repuestos.
      this.repuestos.set(await this.datos.buscarRepuestos(this.filtroRepuesto));
    } catch (err) {
      this.error.set(mensajeError(err));
      // Recargar por si el servidor tenía una versión distinta.
      this.datos.obtenerOrden(this.id()).then((o) => this.mostrar(o)).catch(() => {});
    } finally {
      this.procesando.set(false);
    }
  }

  private mostrar(o: OrdenTrabajo) {
    this.orden.set(o);
    this.diagnostico = o.diagnostico ?? '';
    this.descuento = o.descuento ?? 0;
  }
}
