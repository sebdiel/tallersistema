import { Injectable, inject } from '@angular/core';
import { Observable, firstValueFrom } from 'rxjs';
import { ClientesApi, FiltroOrdenes, OrdenesApi, RepuestosApi, VehiculosApi } from './api.service';
import { AuthService } from './auth.service';
import { ConexionService, esSinConexion } from './conexion.service';
import { calcularTotales } from './costos';
import { OperacionPendiente, db } from './db';
import {
  ESTADOS_ABIERTOS,
  ESTADOS_ADELANTO,
  ESTADOS_CON_REPUESTOS,
  validarTransicion,
} from './estados';
import {
  Cliente,
  EstadoOrden,
  FichaVehiculo,
  ManoObra,
  MetodoPago,
  MovimientoInventario,
  OrdenRepuesto,
  OrdenTrabajo,
  Pago,
  Repuesto,
  RepuestoExterno,
  RepuestoSugerido,
  Servicio,
  Taller,
  Vehiculo,
  formatoNumero,
} from './models';
import { SyncService } from './sync.service';

type Operacion = Omit<OperacionPendiente, 'creadaEn' | 'usuarioId'>;

export interface NuevaOrden {
  tipoAtencion?: 'DIRECTO' | 'REVISION';
  /** Vehículo ya registrado... */
  vehiculoId?: string;
  /** ...o datos de uno nuevo (recepción rápida, funciona sin conexión). */
  nuevoVehiculo?: { placa: string; marca: string; modelo: string; anio?: number | null; clienteId?: string };
  nuevoCliente?: { nombre: string; telefono: string; ciNit?: string | null };
  problemaReportado: string;
  kilometrajeIngreso: number;
  observacionesRecepcion?: string | null;
  fotosRecepcion?: string[];
  mecanicoId?: string | null;
  fechaEntregaEstimada?: string | null;
  costoEstimado?: number | null;
  repuestosSugeridos?: RepuestoSugerido[];
}

const uuid = () => crypto.randomUUID();
const normalizarPlaca = (p: string) => p.toUpperCase().replace(/[\s-]/g, '');
const ahora = () => new Date().toISOString();

/** RN-15: la copia local siempre lleva sus totales recalculados. */
const recalcular = (o: OrdenTrabajo): OrdenTrabajo => ({ ...o, totales: calcularTotales(o) });

/**
 * Acceso a datos con soporte offline (Local-First) para órdenes de trabajo,
 * vehículos y repuestos (HU-15).
 *
 * Lecturas: con conexión y sin cambios pendientes se lee del servidor y se
 * guarda copia en IndexedDB; en otro caso se lee la copia local.
 *
 * Escrituras: se validan las reglas en el dispositivo, se aplica el cambio en
 * la copia local, se encola la operación y, si hay conexión, se sincroniza al
 * instante. Si el servidor rechaza la operación se informa de inmediato.
 */
@Injectable({ providedIn: 'root' })
export class DatosService {
  private readonly ordenesApi = inject(OrdenesApi);
  private readonly clientesApi = inject(ClientesApi);
  private readonly vehiculosApi = inject(VehiculosApi);
  private readonly repuestosApi = inject(RepuestosApi);
  private readonly sync = inject(SyncService);
  private readonly conexion = inject(ConexionService);
  private readonly auth = inject(AuthService);

  // ================================================================ lecturas

  listarOrdenes(f: FiltroOrdenes = {}): Promise<OrdenTrabajo[]> {
    return this.leer(
      () => this.ordenesApi.listar(f),
      (lista) => this.guardarOrdenes(lista),
      async () => {
        const q = f.q?.trim().toLowerCase() ?? '';
        const placa = normalizarPlaca(q);
        return (await db.ordenes.toArray())
          .filter((o) => !f.estado || o.estado === f.estado)
          .filter((o) => !f.abiertas || ESTADOS_ABIERTOS.includes(o.estado))
          .filter(
            (o) =>
              !q ||
              o.vehiculo?.placa.includes(placa) ||
              o.cliente?.nombre.toLowerCase().includes(q) ||
              formatoNumero(o.numero).toLowerCase().includes(q),
          )
          .sort((a, b) => b.fechaIngreso.localeCompare(a.fechaIngreso));
      },
    );
  }

  obtenerOrden(id: string): Promise<OrdenTrabajo> {
    return this.leer(
      () => this.ordenesApi.obtener(id),
      (o) => this.guardarOrdenes([o]),
      async () => {
        const o = await db.ordenes.get(id);
        if (!o) throw new Error('Esta orden no está disponible sin conexión');
        return o;
      },
    );
  }

  buscarVehiculos(q = ''): Promise<Vehiculo[]> {
    return this.leer(
      () => this.vehiculosApi.buscar(q),
      (lista) => db.vehiculos.bulkPut(lista),
      async () => {
        const placa = normalizarPlaca(q);
        const texto = q.trim().toLowerCase();
        const clientes = new Map((await db.clientes.toArray()).map((c) => [c.id, c]));
        return (await db.vehiculos.orderBy('placa').toArray())
          .filter((v) => {
            const cliente = v.cliente ?? clientes.get(v.clienteId);
            return (
              !texto ||
              v.placa.includes(placa) ||
              v.marca.toLowerCase().includes(texto) ||
              v.modelo.toLowerCase().includes(texto) ||
              cliente?.nombre.toLowerCase().includes(texto) ||
              cliente?.telefono.includes(q.trim()) ||
              cliente?.ciNit?.toLowerCase().includes(texto)
            );
          })
          .slice(0, 50)
          .map((v) => ({ ...v, cliente: v.cliente ?? clientes.get(v.clienteId) }));
      },
    );
  }

  buscarClientes(q = ''): Promise<Cliente[]> {
    const texto = q.trim().toLowerCase();
    const local = () =>
      db.clientes
        .orderBy('nombre')
        .filter(
          (c) =>
            c.activo &&
            (!texto ||
              c.nombre.toLowerCase().includes(texto) ||
              c.telefono.includes(q.trim()) ||
              (c.ciNit?.toLowerCase().includes(texto) ?? false)),
        )
        .limit(50)
        .toArray();

    if (this.conexion.enLinea()) {
      return firstValueFrom(this.clientesApi.buscar(q))
        .then(async (remotos) => {
          await db.clientes.bulkPut(remotos);
          if (!(await this.sync.hayPendientes())) return remotos;
          const porId = new Map(remotos.map((c) => [c.id, c]));
          for (const c of await local()) if (!porId.has(c.id)) porId.set(c.id, c);
          return [...porId.values()].sort((a, b) => a.nombre.localeCompare(b.nombre)).slice(0, 50);
        })
        .catch(async (err) => {
          if (!esSinConexion(err)) throw err;
          return local();
        });
    }
    return local();
  }

  buscarRepuestos(q = '', bajoStock = false): Promise<Repuesto[]> {
    return this.leer(
      () => this.repuestosApi.buscar(q, bajoStock),
      (lista) => db.repuestos.bulkPut(lista),
      async () => {
        const palabras = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
        return (await db.repuestos.orderBy('nombre').toArray()).filter(
          (r) =>
            r.activo &&
            (!bajoStock || r.stock <= r.stockMinimo) &&
            palabras.every(palabra => [r.codigo, r.nombre, r.marca, r.categoria, r.marcaVehiculo, r.modeloVehiculo]
              .filter(Boolean).join(' ').toLowerCase().includes(palabra)),
        );
      },
    );
  }

  /** Catálogo de servicios (copia local, sirve sin conexión). */
  servicios(): Promise<Servicio[]> {
    return db.servicios.orderBy('nombre').toArray();
  }

  /** Datos del taller para el comprobante. */
  async taller(): Promise<Taller | null> {
    const m = await db.meta.get('taller');
    return m ? JSON.parse(m.valor) : null;
  }

  /** Personal activo del taller (para asignar mecánico). */
  async personal() {
    return db.personal.toArray();
  }

  /** RN-26: vehículos con entrega comprometida por día (órdenes abiertas). Funciona sin conexión. */
  async agendaEntregas(): Promise<Record<string, OrdenTrabajo[]>> {
    const abiertas = await this.listarOrdenes({ abiertas: true });
    const agenda: Record<string, OrdenTrabajo[]> = {};
    for (const o of abiertas) {
      if (o.fechaEntregaEstimada) (agenda[o.fechaEntregaEstimada] ??= []).push(o);
    }
    return agenda;
  }

  async resumenOrdenes(): Promise<Record<string, number>> {
    const abiertas = await this.listarOrdenes({ abiertas: true });
    return Object.fromEntries(
      ESTADOS_ABIERTOS.map((e) => [e, abiertas.filter((o) => o.estado === e).length]),
    );
  }

  // ============================================================== escrituras

  /** HU-09 / HU-15: recibir un vehículo (con o sin conexión). */
  async crearOrden(d: NuevaOrden): Promise<OrdenTrabajo> {
    const ops: Operacion[] = [];
    let cliente: Cliente | undefined;
    let vehiculo: Vehiculo | undefined;

    if (d.problemaReportado.trim().length < 5) {
      throw new Error('Indique el motivo de ingreso (mínimo 5 caracteres)');
    }

    if (d.nuevoCliente) {
      cliente = {
        id: uuid(),
        nombre: d.nuevoCliente.nombre.trim(),
        telefono: d.nuevoCliente.telefono.trim(),
        ciNit: d.nuevoCliente.ciNit?.trim() || null,
        email: null,
        direccion: null,
        activo: true,
      };
      ops.push({
        id: uuid(),
        tipo: 'cliente.crear',
        datos: { id: cliente.id, nombre: cliente.nombre, telefono: cliente.telefono, ciNit: cliente.ciNit },
        descripcion: `Registrar cliente ${cliente.nombre}`,
      });
    }

    if (d.nuevoVehiculo) {
      const placa = normalizarPlaca(d.nuevoVehiculo.placa);
      if (await db.vehiculos.where('placa').equals(placa).count()) {
        throw new Error('La placa ya está registrada');
      }
      const clienteId = cliente?.id ?? d.nuevoVehiculo.clienteId;
      if (!clienteId) throw new Error('Indique el propietario del vehículo');
      cliente ??= await db.clientes.get(clienteId);
      vehiculo = {
        id: uuid(),
        clienteId,
        placa,
        marca: d.nuevoVehiculo.marca.trim(),
        modelo: d.nuevoVehiculo.modelo.trim(),
        anio: d.nuevoVehiculo.anio ?? null,
        color: null,
        nroChasis: null,
        combustible: null,
        kilometraje: d.kilometrajeIngreso,
        observaciones: null,
      };
      ops.push({
        id: uuid(),
        tipo: 'vehiculo.crear',
        datos: {
          id: vehiculo.id,
          clienteId,
          placa,
          marca: vehiculo.marca,
          modelo: vehiculo.modelo,
          anio: vehiculo.anio,
          kilometraje: d.kilometrajeIngreso,
        },
        descripcion: `Registrar vehículo ${placa}`,
      });
    } else {
      vehiculo = (await db.vehiculos.get(d.vehiculoId!)) ?? undefined;
      if (!vehiculo) throw new Error('Seleccione un vehículo');
      cliente = (await db.clientes.get(vehiculo.clienteId)) ?? vehiculo.cliente;
      // RN-07
      if (d.kilometrajeIngreso < vehiculo.kilometraje) {
        throw new Error(
          `El kilometraje no puede ser menor al último registrado (${vehiculo.kilometraje} km)`,
        );
      }
      // RN-06
      const abierta = (await db.ordenes.where('vehiculoId').equals(vehiculo.id).toArray()).find(
        (o) => ESTADOS_ABIERTOS.includes(o.estado),
      );
      if (abierta) {
        throw new Error(
          `El vehículo ${vehiculo.placa} ya tiene la orden ${formatoNumero(abierta.numero)} abierta`,
        );
      }
    }

    const mecanico = d.mecanicoId ? await db.personal.get(d.mecanicoId) : null;
    const fecha = ahora();
    const orden: OrdenTrabajo = {
      id: uuid(),
      numero: null,
      vehiculoId: vehiculo.id,
      clienteId: vehiculo.clienteId,
      mecanicoId: d.mecanicoId ?? null,
      estado: 'RECIBIDO',
      problemaReportado: d.problemaReportado.trim(),
      observacionesRecepcion: d.observacionesRecepcion?.trim() || null,
      tipoAtencion: d.tipoAtencion ?? 'REVISION',
      fotosRecepcion: d.fotosRecepcion ?? [],
      diagnostico: null,
      kilometrajeIngreso: d.kilometrajeIngreso,
      sinRepuestos: false,
      descuento: 0,
      manoObra: [],
      externos: [],
      pagos: [],
      fechaIngreso: fecha,
      fechaTerminado: null,
      fechaEntrega: null,
      fechaEntregaEstimada: d.fechaEntregaEstimada ?? null,
      costoEstimado: d.costoEstimado ?? null,
      repuestosSugeridos: d.repuestosSugeridos?.length ? d.repuestosSugeridos : null,
      vehiculo: { ...vehiculo, kilometraje: d.kilometrajeIngreso },
      cliente,
      mecanico,
      repuestos: [],
      historial: [this.entradaHistorial(null, 'RECIBIDO', 'Vehículo recibido', fecha)],
      _pendiente: true,
    };
    ops.push({
      id: uuid(),
      tipo: 'orden.crear',
      datos: {
        id: orden.id,
        vehiculoId: vehiculo.id,
        problemaReportado: orden.problemaReportado,
        kilometrajeIngreso: d.kilometrajeIngreso,
        observacionesRecepcion: orden.observacionesRecepcion,
        tipoAtencion: orden.tipoAtencion,
        fotosRecepcion: orden.fotosRecepcion ?? [],
        mecanicoId: orden.mecanicoId,
        fechaIngreso: fecha,
        fechaEntregaEstimada: orden.fechaEntregaEstimada,
        costoEstimado: orden.costoEstimado,
        repuestosSugeridos: orden.repuestosSugeridos ?? undefined,
      },
      descripcion: `Recibir ${vehiculo.placa}`,
    });

    return this.ejecutar(ops, orden.id, [], async () => {
      if (cliente && d.nuevoCliente) await db.clientes.put(cliente);
      await db.vehiculos.put({ ...vehiculo!, kilometraje: d.kilometrajeIngreso });
      await db.ordenes.put(recalcular(orden));
    });
  }

  /** HU-10: cambio de estado según la máquina de estados. */
  async cambiarEstado(o: OrdenTrabajo, destino: EstadoOrden, comentario?: string | null) {
    const orden = structuredClone(o);
    const usuario = this.auth.usuario()!;

    if (destino === 'EN_DIAGNOSTICO' && !orden.mecanicoId && usuario.rol === 'MECANICO') {
      orden.mecanicoId = usuario.id;
      orden.mecanico = { id: usuario.id, nombre: usuario.nombre, rol: usuario.rol };
    }
    this.verificarPermiso(orden);
    const t = calcularTotales(orden);
    const error = validarTransicion(
      {
        ...orden,
        totalRepuestos: (orden.repuestos?.length ?? 0) + (orden.externos?.length ?? 0),
        saldo: t.saldo,
        pagado: t.pagado,
        esAdmin: usuario.rol === 'ADMIN',
      },
      destino,
      comentario,
    );
    if (error) throw new Error(error);

    const fecha = ahora();
    const devueltos = destino === 'CANCELADO' ? (orden.repuestos ?? []) : [];
    orden.historial = [
      ...(orden.historial ?? []),
      this.entradaHistorial(orden.estado, destino, comentario ?? null, fecha),
    ];
    orden.estado = destino;
    if (destino === 'EN_DIAGNOSTICO') orden.tipoAtencion = 'REVISION';
    if (destino === 'TERMINADO') orden.fechaTerminado = fecha;
    if (destino === 'EN_REPARACION') orden.fechaTerminado = null;
    // RN-29: se guarda el total que aceptó el cliente.
    if (o.estado === 'EN_DIAGNOSTICO' && destino === 'EN_REPARACION') orden.presupuestoAprobado = t.total;
    if (destino === 'ENTREGADO') orden.fechaEntrega = fecha;
    if (destino === 'CANCELADO') orden.repuestos = [];
    orden._pendiente = true;

    return this.ejecutar(
      [
        {
          id: uuid(),
          tipo: 'orden.estado',
          ref: orden.id,
          datos: { estado: destino, comentario: comentario ?? null, fecha },
          descripcion: `${formatoNumero(orden.numero)} → ${destino}`,
        },
      ],
      orden.id,
      devueltos.map((l) => l.repuestoId),
      async () => {
        // RN-14: al cancelar, los repuestos vuelven al stock local.
        for (const l of devueltos) await this.moverStockLocal(l.repuestoId, l.cantidad);
        await db.ordenes.put(recalcular(orden));
      },
    );
  }

  async actualizarOrden(
    o: OrdenTrabajo,
    cambios: {
      tipoAtencion?: 'DIRECTO' | 'REVISION';
      diagnostico?: string | null;
      sinRepuestos?: boolean;
      observacionesRecepcion?: string | null;
      fechaEntregaEstimada?: string | null;
    },
  ) {
    this.verificarPermiso(o);
    if (cambios.tipoAtencion !== undefined && !['RECIBIDO', 'EN_DIAGNOSTICO'].includes(o.estado)) {
      throw new Error('El tipo de atención solo se cambia antes de iniciar el trabajo');
    }
    if (!['RECIBIDO', ...ESTADOS_CON_REPUESTOS].includes(o.estado)) {
      throw new Error('La orden ya no se puede modificar');
    }
    if (cambios.sinRepuestos !== undefined && !ESTADOS_CON_REPUESTOS.includes(o.estado)) {
      throw new Error('Primero inicie el diagnóstico');
    }
    if (cambios.sinRepuestos && (o.repuestos?.length ?? 0) > 0) {
      throw new Error('La orden ya tiene repuestos registrados');
    }
    const orden = { ...structuredClone(o), ...cambios, _pendiente: true };
    return this.ejecutar(
      [
        {
          id: uuid(),
          tipo: 'orden.actualizar',
          ref: o.id,
          datos: cambios,
          descripcion: `Actualizar ${formatoNumero(o.numero)}`,
        },
      ],
      o.id,
      [],
      () => db.ordenes.put(recalcular(orden)),
    );
  }

  /** HU-11 (solo administrador). */
  async asignarMecanico(o: OrdenTrabajo, mecanicoId: string | null) {
    if (!ESTADOS_ABIERTOS.includes(o.estado)) throw new Error('La orden está cerrada');
    if (!mecanicoId && o.estado !== 'RECIBIDO') {
      throw new Error('Una orden en curso debe tener un mecánico asignado');
    }
    const mecanico = mecanicoId ? ((await db.personal.get(mecanicoId)) ?? null) : null;
    const orden = { ...structuredClone(o), mecanicoId, mecanico, _pendiente: true };
    return this.ejecutar(
      [
        {
          id: uuid(),
          tipo: 'orden.mecanico',
          ref: o.id,
          datos: { mecanicoId },
          descripcion: `Asignar mecánico a ${formatoNumero(o.numero)}`,
        },
      ],
      o.id,
      [],
      () => db.ordenes.put(recalcular(orden)),
    );
  }

  /** HU-13 / RN-10: agregar repuesto descuenta stock (también sin conexión). */
  async agregarRepuesto(o: OrdenTrabajo, repuestoId: string, cantidad: number) {
    this.verificarPermiso(o);
    this.verificarEstadoRepuestos(o);
    if (!(cantidad > 0)) throw new Error('La cantidad debe ser mayor a 0');

    const repuesto = await db.repuestos.get(repuestoId);
    if (!repuesto) throw new Error('El repuesto no existe');
    if (repuesto.stock < cantidad) {
      throw new Error(
        `Stock insuficiente de "${repuesto.nombre}": disponible ${repuesto.stock} ${repuesto.unidad.toLowerCase()}`,
      );
    }

    const linea: OrdenRepuesto = {
      id: uuid(),
      repuestoId,
      cantidad,
      precioUnitario: repuesto.precioVenta,
      repuesto: { ...repuesto, stock: repuesto.stock - cantidad },
    };
    const orden = structuredClone(o);
    orden.repuestos = [...(orden.repuestos ?? []), linea];
    orden.sinRepuestos = false;
    orden._pendiente = true;

    return this.ejecutar(
      [
        {
          id: uuid(),
          tipo: 'orden.repuesto.agregar',
          ref: o.id,
          datos: { id: linea.id, repuestoId, cantidad },
          descripcion: `${cantidad} × ${repuesto.nombre} en ${formatoNumero(o.numero)}`,
        },
      ],
      o.id,
      [repuestoId],
      async () => {
        await this.moverStockLocal(repuestoId, -cantidad);
        await db.ordenes.put(recalcular(orden));
      },
    );
  }

  async quitarRepuesto(o: OrdenTrabajo, linea: OrdenRepuesto) {
    this.verificarPermiso(o);
    this.verificarEstadoRepuestos(o);
    this.verificarTotalCubrePagos(o, linea.cantidad * linea.precioUnitario);
    const orden = structuredClone(o);
    orden.repuestos = (orden.repuestos ?? []).filter((l) => l.id !== linea.id);
    orden._pendiente = true;

    return this.ejecutar(
      [
        {
          id: uuid(),
          tipo: 'orden.repuesto.quitar',
          ref: o.id,
          datos: { lineaId: linea.id },
          descripcion: `Quitar ${linea.repuesto?.nombre ?? 'repuesto'} de ${formatoNumero(o.numero)}`,
        },
      ],
      o.id,
      [linea.repuestoId],
      async () => {
        await this.moverStockLocal(linea.repuestoId, linea.cantidad);
        await db.ordenes.put(recalcular(orden));
      },
    );
  }

  /** RN-10 / RN-29: corregir cantidad o precio; la diferencia mueve el stock (también sin conexión). */
  async editarRepuesto(o: OrdenTrabajo, linea: OrdenRepuesto, d: { cantidad: number; precioUnitario: number; motivo: string | null }) {
    this.verificarPermiso(o);
    this.verificarEstadoRepuestos(o);
    if (!(d.cantidad > 0)) throw new Error('La cantidad debe ser mayor a 0');
    if (!(d.precioUnitario >= 0)) throw new Error('El precio no puede ser negativo');
    const diferencia = Math.round((d.cantidad - linea.cantidad) * 100) / 100;
    if (diferencia > 0) {
      const repuesto = await db.repuestos.get(linea.repuestoId);
      if (repuesto && repuesto.stock < diferencia) {
        throw new Error(
          `Stock insuficiente de "${repuesto.nombre}": disponible ${repuesto.stock} ${repuesto.unidad.toLowerCase()}`,
        );
      }
    }
    const baja = linea.cantidad * linea.precioUnitario - d.cantidad * d.precioUnitario;
    if (baja > 0) this.verificarTotalCubrePagos(o, baja);

    const nueva: OrdenRepuesto = {
      ...linea,
      cantidad: d.cantidad,
      precioUnitario: d.precioUnitario,
      motivoCambio: d.motivo?.trim() || linea.motivoCambio || null,
      repuesto: linea.repuesto ? { ...linea.repuesto, stock: linea.repuesto.stock - diferencia } : undefined,
    };
    const orden = structuredClone(o);
    orden.repuestos = (orden.repuestos ?? []).map((l) => (l.id === linea.id ? nueva : l));
    orden._pendiente = true;
    return this.ejecutar(
      [
        {
          id: uuid(),
          tipo: 'orden.repuesto.editar',
          ref: o.id,
          datos: { lineaId: linea.id, cantidad: d.cantidad, precioUnitario: d.precioUnitario, motivo: d.motivo?.trim() || null },
          descripcion: `Cambiar ${linea.repuesto?.nombre ?? 'repuesto'} en ${formatoNumero(o.numero)}`,
        },
      ],
      o.id,
      [linea.repuestoId],
      async () => {
        if (diferencia) await this.moverStockLocal(linea.repuestoId, -diferencia);
        await db.ordenes.put(recalcular(orden));
      },
    );
  }

  // ======================================================= costos y pagos

  /** HU-18: mano de obra (del catálogo o libre). */
  async agregarManoObra(
    o: OrdenTrabajo,
    d: { servicioId?: string | null; descripcion: string; monto: number },
  ) {
    this.verificarPermiso(o);
    this.verificarEstadoCostos(o);
    if (d.descripcion.trim().length < 3) throw new Error('Describa el trabajo realizado');
    if (!(d.monto >= 0)) throw new Error('Indique el precio del servicio');

    const linea: ManoObra = {
      id: uuid(),
      servicioId: d.servicioId ?? null,
      descripcion: d.descripcion.trim(),
      monto: d.monto,
      mecanicoId: o.mecanicoId,
      mecanico: o.mecanico ?? null,
    };
    const orden = structuredClone(o);
    orden.manoObra = [...(orden.manoObra ?? []), linea];
    orden._pendiente = true;

    return this.ejecutar(
      [
        {
          id: uuid(),
          tipo: 'orden.manoobra.agregar',
          ref: o.id,
          datos: {
            id: linea.id,
            servicioId: linea.servicioId,
            descripcion: linea.descripcion,
            monto: linea.monto,
          },
          descripcion: `Servicio "${linea.descripcion}" en ${formatoNumero(o.numero)}`,
        },
      ],
      o.id,
      [],
      () => db.ordenes.put(recalcular(orden)),
    );
  }

  async quitarManoObra(o: OrdenTrabajo, linea: ManoObra) {
    this.verificarPermiso(o);
    this.verificarEstadoCostos(o);
    this.verificarTotalCubrePagos(o, linea.monto);
    const orden = structuredClone(o);
    orden.manoObra = (orden.manoObra ?? []).filter((l) => l.id !== linea.id);
    orden._pendiente = true;
    return this.ejecutar(
      [
        {
          id: uuid(),
          tipo: 'orden.manoobra.quitar',
          ref: o.id,
          datos: { lineaId: linea.id },
          descripcion: `Quitar "${linea.descripcion}" de ${formatoNumero(o.numero)}`,
        },
      ],
      o.id,
      [],
      () => db.ordenes.put(recalcular(orden)),
    );
  }

  /** RN-28: repuesto que trae el cliente o que el taller compra afuera. */
  async agregarRepuestoExterno(
    o: OrdenTrabajo,
    d: { descripcion: string; cantidad: number; origen: 'CLIENTE' | 'TALLER'; costoUnitario?: number | null; precioUnitario?: number | null },
  ) {
    this.verificarPermiso(o);
    this.verificarEstadoCostos(o);
    if (d.descripcion.trim().length < 3) throw new Error('Indique qué repuesto es');
    if (!(d.cantidad > 0)) throw new Error('La cantidad debe ser mayor a 0');
    const delCliente = d.origen === 'CLIENTE';
    if (!delCliente && !(d.precioUnitario != null && d.precioUnitario >= 0)) {
      throw new Error('Indique cuánto se cobra por el repuesto');
    }

    const linea: RepuestoExterno = {
      id: uuid(),
      descripcion: d.descripcion.trim(),
      cantidad: d.cantidad,
      origen: d.origen,
      costoUnitario: delCliente ? null : (d.costoUnitario ?? null),
      precioUnitario: delCliente ? 0 : d.precioUnitario!,
    };
    const orden = structuredClone(o);
    orden.externos = [...(orden.externos ?? []), linea];
    orden._pendiente = true;

    return this.ejecutar(
      [
        {
          id: uuid(),
          tipo: 'orden.externo.agregar',
          ref: o.id,
          datos: { ...linea },
          descripcion: `Repuesto externo "${linea.descripcion}" en ${formatoNumero(o.numero)}`,
        },
      ],
      o.id,
      [],
      () => db.ordenes.put(recalcular(orden)),
    );
  }

  async quitarRepuestoExterno(o: OrdenTrabajo, linea: RepuestoExterno) {
    this.verificarPermiso(o);
    this.verificarEstadoCostos(o);
    this.verificarTotalCubrePagos(o, linea.cantidad * linea.precioUnitario);
    const orden = structuredClone(o);
    orden.externos = (orden.externos ?? []).filter((l) => l.id !== linea.id);
    orden._pendiente = true;
    return this.ejecutar(
      [
        {
          id: uuid(),
          tipo: 'orden.externo.quitar',
          ref: o.id,
          datos: { lineaId: linea.id },
          descripcion: `Quitar "${linea.descripcion}" de ${formatoNumero(o.numero)}`,
        },
      ],
      o.id,
      [],
      () => db.ordenes.put(recalcular(orden)),
    );
  }

  /** RN-29: corregir precio o cantidad de un repuesto externo. */
  async editarRepuestoExterno(
    o: OrdenTrabajo,
    linea: RepuestoExterno,
    d: { cantidad: number; precioUnitario: number; costoUnitario: number | null; motivo: string | null },
  ) {
    this.verificarPermiso(o);
    this.verificarEstadoCostos(o);
    if (!(d.cantidad > 0)) throw new Error('La cantidad debe ser mayor a 0');
    if (!(d.precioUnitario >= 0)) throw new Error('Indique cuánto se cobra por el repuesto');
    const delCliente = linea.origen === 'CLIENTE';
    const precioUnitario = delCliente ? 0 : d.precioUnitario;
    const baja = linea.cantidad * linea.precioUnitario - d.cantidad * precioUnitario;
    if (baja > 0) this.verificarTotalCubrePagos(o, baja);

    const nueva: RepuestoExterno = {
      ...linea,
      cantidad: d.cantidad,
      precioUnitario,
      costoUnitario: delCliente ? null : d.costoUnitario,
      motivoCambio: d.motivo?.trim() || linea.motivoCambio || null,
    };
    const orden = structuredClone(o);
    orden.externos = (orden.externos ?? []).map((l) => (l.id === linea.id ? nueva : l));
    orden._pendiente = true;
    return this.ejecutar(
      [
        {
          id: uuid(),
          tipo: 'orden.externo.editar',
          ref: o.id,
          datos: {
            lineaId: linea.id,
            cantidad: nueva.cantidad,
            precioUnitario: nueva.precioUnitario,
            costoUnitario: nueva.costoUnitario,
            motivo: d.motivo?.trim() || null,
          },
          descripcion: `Cambiar "${linea.descripcion}" en ${formatoNumero(o.numero)}`,
        },
      ],
      o.id,
      [],
      () => db.ordenes.put(recalcular(orden)),
    );
  }

  /** RN-29: corregir descripción o monto de la mano de obra. */
  async editarManoObra(o: OrdenTrabajo, linea: ManoObra, d: { descripcion: string; monto: number; motivo: string | null }) {
    this.verificarPermiso(o);
    this.verificarEstadoCostos(o);
    if (d.descripcion.trim().length < 3) throw new Error('Describa el trabajo realizado');
    if (!(d.monto >= 0)) throw new Error('Indique el precio del servicio');
    if (linea.monto - d.monto > 0) this.verificarTotalCubrePagos(o, linea.monto - d.monto);

    const nueva: ManoObra = {
      ...linea,
      descripcion: d.descripcion.trim(),
      monto: d.monto,
      motivoCambio: d.motivo?.trim() || linea.motivoCambio || null,
    };
    const orden = structuredClone(o);
    orden.manoObra = (orden.manoObra ?? []).map((l) => (l.id === linea.id ? nueva : l));
    orden._pendiente = true;
    return this.ejecutar(
      [
        {
          id: uuid(),
          tipo: 'orden.manoobra.editar',
          ref: o.id,
          datos: { lineaId: linea.id, descripcion: nueva.descripcion, monto: nueva.monto, motivo: d.motivo?.trim() || null },
          descripcion: `Cambiar "${linea.descripcion}" en ${formatoNumero(o.numero)}`,
        },
      ],
      o.id,
      [],
      () => db.ordenes.put(recalcular(orden)),
    );
  }

  /** RN-16 (solo administrador). */
  async aplicarDescuento(o: OrdenTrabajo, descuento: number) {
    this.verificarEstadoCostos(o);
    const t = calcularTotales(o);
    if (!(descuento >= 0)) throw new Error('Descuento inválido');
    if (descuento > t.subtotal) {
      throw new Error(`El descuento no puede superar el subtotal (Bs ${t.subtotal.toFixed(2)})`);
    }
    if (t.subtotal - descuento < t.pagado - 0.001) {
      throw new Error(
        `Con ese descuento el total quedaría por debajo de lo ya pagado (Bs ${t.pagado.toFixed(2)})`,
      );
    }
    const orden = { ...structuredClone(o), descuento, _pendiente: true };
    return this.ejecutar(
      [
        {
          id: uuid(),
          tipo: 'orden.descuento',
          ref: o.id,
          datos: { descuento },
          descripcion: `Descuento Bs ${descuento} en ${formatoNumero(o.numero)}`,
        },
      ],
      o.id,
      [],
      () => db.ordenes.put(recalcular(orden)),
    );
  }

  /** HU-21 / RN-17: el pago no puede superar el saldo. */
  async registrarPago(
    o: OrdenTrabajo,
    d: { monto: number; metodo: MetodoPago; referencia?: string | null },
  ) {
    if (o.estado === 'CANCELADO') throw new Error('No se registran pagos en una orden cancelada');
    if (!(d.monto > 0)) throw new Error('El monto debe ser mayor a 0');
    // RN-30: no se reciben adelantos; se cobra recién desde En trabajo.
    if (ESTADOS_ADELANTO.includes(o.estado)) {
      throw new Error('No se registran adelantos: el cobro se habilita desde En trabajo');
    }
    const t = calcularTotales(o);
    if (d.monto > t.saldo + 0.001) {
      throw new Error(
        t.saldo <= 0
          ? 'La orden no tiene saldo pendiente'
          : `El pago supera el saldo pendiente (Bs ${t.saldo.toFixed(2)})`,
      );
    }
    const u = this.auth.usuario()!;
    const pago: Pago = {
      id: uuid(),
      monto: d.monto,
      metodo: d.metodo,
      referencia: d.referencia?.trim() || null,
      fecha: ahora(),
      anulado: false,
      motivoAnulacion: null,
      usuario: { id: u.id, nombre: u.nombre },
    };
    const orden = structuredClone(o);
    orden.pagos = [...(orden.pagos ?? []), pago];
    orden._pendiente = true;
    return this.ejecutar(
      [
        {
          id: uuid(),
          tipo: 'orden.pago.registrar',
          ref: o.id,
          datos: {
            id: pago.id,
            monto: pago.monto,
            metodo: pago.metodo,
            referencia: pago.referencia,
            fecha: pago.fecha,
          },
          descripcion: `Cobro Bs ${pago.monto} (${pago.metodo}) en ${formatoNumero(o.numero)}`,
        },
      ],
      o.id,
      [],
      () => db.ordenes.put(recalcular(orden)),
    );
  }

  /** Solo administrador: el pago queda registrado como anulado. */
  async anularPago(o: OrdenTrabajo, pago: Pago, motivo: string) {
    if (motivo.trim().length < 3) throw new Error('Indique el motivo de la anulación');
    const orden = structuredClone(o);
    orden.pagos = (orden.pagos ?? []).map((p) =>
      p.id === pago.id ? { ...p, anulado: true, motivoAnulacion: motivo.trim() } : p,
    );
    orden._pendiente = true;
    return this.ejecutar(
      [
        {
          id: uuid(),
          tipo: 'orden.pago.anular',
          ref: o.id,
          datos: { pagoId: pago.id, motivo: motivo.trim() },
          descripcion: `Anular cobro de Bs ${pago.monto} en ${formatoNumero(o.numero)}`,
        },
      ],
      o.id,
      [],
      () => db.ordenes.put(recalcular(orden)),
    );
  }

  // ============================================ clientes, vehículos, inventario

  /** HU-05: listado de clientes (con o sin conexión). */
  listarClientes(q = '', inactivos = false): Promise<Cliente[]> {
    return this.leer(
      () => this.clientesApi.buscar(q, inactivos),
      (lista) => db.clientes.bulkPut(lista.map(({ vehiculos, ...c }) => c)),
      async () => {
        const texto = q.trim().toLowerCase();
        const vehiculos = await db.vehiculos.toArray();
        return (await db.clientes.orderBy('nombre').toArray())
          .filter(
            (c) =>
              (inactivos || c.activo) &&
              (!texto ||
                c.nombre.toLowerCase().includes(texto) ||
                c.telefono.includes(q.trim()) ||
                (c.ciNit?.toLowerCase().includes(texto) ?? false)),
          )
          .map((c) => ({ ...c, totalVehiculos: vehiculos.filter((v) => v.clienteId === c.id).length }));
      },
    );
  }

  obtenerCliente(id: string): Promise<Cliente> {
    return this.leer(
      () => this.clientesApi.obtener(id),
      async (c) => {
        const { vehiculos, ...cliente } = c;
        await db.clientes.put(cliente);
        if (vehiculos?.length) await db.vehiculos.bulkPut(vehiculos.map((v) => ({ ...v, clienteId: c.id })));
      },
      async () => {
        const c = await db.clientes.get(id);
        if (!c) throw new Error('Este cliente no está disponible sin conexión');
        const vehiculos = await db.vehiculos.where('clienteId').equals(id).sortBy('placa');
        return { ...c, vehiculos };
      },
    );
  }

  /** HU-04: registrar o editar un cliente (con o sin conexión). Devuelve su id. */
  async guardarCliente(
    id: string | undefined,
    d: { nombre: string; telefono: string; ciNit?: string | null; email?: string | null; direccion?: string | null },
  ): Promise<string> {
    const limpio = (v?: string | null) => v?.trim() || null;
    const datos = {
      nombre: d.nombre.trim(),
      telefono: d.telefono.trim(),
      ciNit: limpio(d.ciNit),
      email: limpio(d.email),
      direccion: limpio(d.direccion),
    };
    if (datos.ciNit) {
      const repetido = await db.clientes.filter((c) => c.id !== id && c.ciNit === datos.ciNit).first();
      if (repetido) throw new Error(`El CI/NIT ya está registrado (${repetido.nombre})`);
    }

    const previo = id ? await db.clientes.get(id) : undefined;
    const clienteId = id ?? uuid();
    const cliente: Cliente = { activo: true, ...previo, ...datos, id: clienteId };
    await this.ejecutarSimple(
      [
        id
          ? { id: uuid(), tipo: 'cliente.actualizar', ref: id, datos, descripcion: `Editar cliente ${datos.nombre}` }
          : { id: uuid(), tipo: 'cliente.crear', datos: { id: clienteId, ...datos }, descripcion: `Registrar cliente ${datos.nombre}` },
      ],
      () => db.clientes.put(cliente),
      () => this.obtenerCliente(clienteId),
      () => (previo ? db.clientes.put(previo) : db.clientes.delete(clienteId)),
    );
    return clienteId;
  }

  /** RN-04 (solo administrador): desactivar o reactivar un cliente. */
  async cambiarEstadoCliente(c: Cliente): Promise<Cliente> {
    const { vehiculos, ...previo } = c;
    const activo = !c.activo;
    await this.ejecutarSimple(
      [
        {
          id: uuid(),
          tipo: 'cliente.actualizar',
          ref: c.id,
          datos: { activo },
          descripcion: `${activo ? 'Reactivar' : 'Desactivar'} cliente ${c.nombre}`,
        },
      ],
      () => db.clientes.put({ ...previo, activo }),
      () => this.obtenerCliente(c.id),
      () => db.clientes.put(previo),
    );
    return { ...c, activo };
  }

  /** HU-07: ficha técnica e historial del vehículo (con o sin conexión). */
  fichaVehiculo(id: string): Promise<FichaVehiculo> {
    return this.leer(
      () => this.vehiculosApi.ficha(id),
      async (f) => {
        await db.vehiculos.put(f.vehiculo);
        if (f.vehiculo.cliente) {
          const { vehiculos, ...cliente } = f.vehiculo.cliente;
          await db.clientes.put(cliente);
        }
      },
      async () => {
        const v = await db.vehiculos.get(id);
        if (!v) throw new Error('Este vehículo no está disponible sin conexión');
        const cliente = (await db.clientes.get(v.clienteId)) ?? v.cliente;
        const historial = (await db.ordenes.where('vehiculoId').equals(id).toArray()).sort((a, b) =>
          b.fechaIngreso.localeCompare(a.fechaIngreso),
        );
        return { vehiculo: { ...v, cliente }, historial };
      },
    );
  }

  /** HU-06: registrar o editar un vehículo (con o sin conexión). Devuelve su id. */
  async guardarVehiculo(
    id: string | undefined,
    d: {
      clienteId: string;
      placa: string;
      marca: string;
      modelo: string;
      anio: number | null;
      color?: string | null;
      combustible?: string | null;
      nroChasis?: string | null;
      kilometraje: number;
      observaciones?: string | null;
    },
  ): Promise<string> {
    const limpio = (v?: string | null) => v?.trim() || null;
    const datos = {
      clienteId: d.clienteId,
      placa: normalizarPlaca(d.placa),
      marca: d.marca.trim(),
      modelo: d.modelo.trim(),
      anio: d.anio ?? null,
      color: limpio(d.color),
      combustible: d.combustible || null,
      nroChasis: limpio(d.nroChasis),
      kilometraje: d.kilometraje ?? 0,
      observaciones: limpio(d.observaciones),
    };
    // RN-01: placa única en el taller.
    const repetida = await db.vehiculos.where('placa').equals(datos.placa).filter((v) => v.id !== id).first();
    if (repetida) throw new Error('La placa ya está registrada');

    const previo = id ? await db.vehiculos.get(id) : undefined;
    // RN-07: el kilometraje no retrocede.
    if (previo && datos.kilometraje < previo.kilometraje) {
      throw new Error(`El kilometraje no puede ser menor al último registrado (${previo.kilometraje} km)`);
    }
    const vehiculoId = id ?? uuid();
    const cliente = await db.clientes.get(datos.clienteId);
    const vehiculo: Vehiculo = { ...previo, ...datos, id: vehiculoId, cliente };
    await this.ejecutarSimple(
      [
        id
          ? { id: uuid(), tipo: 'vehiculo.actualizar', ref: id, datos, descripcion: `Editar vehículo ${datos.placa}` }
          : { id: uuid(), tipo: 'vehiculo.crear', datos: { id: vehiculoId, ...datos }, descripcion: `Registrar vehículo ${datos.placa}` },
      ],
      () => db.vehiculos.put(vehiculo),
      () => this.fichaVehiculo(vehiculoId),
      () => (previo ? db.vehiculos.put(previo) : db.vehiculos.delete(vehiculoId)),
    );
    return vehiculoId;
  }

  /** Detalle del repuesto con su kardex (el kardex se guarda para verlo sin conexión). */
  detalleRepuesto(id: string): Promise<{ repuesto: Repuesto; movimientos: MovimientoInventario[] }> {
    return this.leer(
      () => this.repuestosApi.detalle(id),
      async (d) => {
        await db.repuestos.put(d.repuesto);
        await db.meta.put({ clave: `kardex:${id}`, valor: JSON.stringify(d.movimientos) });
      },
      async () => {
        const repuesto = await db.repuestos.get(id);
        if (!repuesto) throw new Error('Este repuesto no está disponible sin conexión');
        return { repuesto, movimientos: await this.kardexLocal(id) };
      },
    );
  }

  /** Reposición de stock (solo administrador, con o sin conexión). */
  async registrarEntrada(r: Repuesto, d: { cantidad: number; precioCompra?: number | null; motivo?: string | null }) {
    if (!(d.cantidad > 0)) throw new Error('La cantidad debe ser mayor a 0');
    const datos: Record<string, unknown> = { cantidad: d.cantidad };
    if (d.precioCompra != null) datos['precioCompra'] = d.precioCompra;
    if (d.motivo?.trim()) datos['motivo'] = d.motivo.trim();
    const stock = Math.round((r.stock + d.cantidad) * 100) / 100;
    await this.movimientoStock(
      r,
      { id: uuid(), tipo: 'repuesto.entrada', ref: r.id, datos, descripcion: `Entrada de ${d.cantidad} × ${r.nombre}` },
      { ...r, stock, ...(d.precioCompra != null ? { precioCompra: d.precioCompra } : {}) },
      { tipo: 'ENTRADA', cantidad: d.cantidad, stockResultante: stock, motivo: d.motivo?.trim() || 'Compra / reposición' },
    );
  }

  /** Ajuste por conteo físico (solo administrador, con o sin conexión). */
  async ajustarStock(r: Repuesto, d: { stockReal: number; motivo: string }) {
    if (!(d.stockReal >= 0)) throw new Error('El stock contado no puede ser negativo');
    if (d.motivo.trim().length < 3) throw new Error('Indique el motivo del ajuste');
    const diferencia = Math.round((d.stockReal - r.stock) * 100) / 100;
    if (diferencia === 0) throw new Error('El stock ya coincide con el conteo');
    await this.movimientoStock(
      r,
      {
        id: uuid(),
        tipo: 'repuesto.ajuste',
        ref: r.id,
        datos: { stockReal: d.stockReal, motivo: d.motivo.trim() },
        descripcion: `Ajuste de ${r.nombre} a ${d.stockReal}`,
      },
      { ...r, stock: d.stockReal },
      { tipo: 'AJUSTE', cantidad: diferencia, stockResultante: d.stockReal, motivo: d.motivo.trim() },
    );
  }

  private async movimientoStock(
    previo: Repuesto,
    op: Operacion,
    nuevo: Repuesto,
    mov: Pick<MovimientoInventario, 'tipo' | 'cantidad' | 'stockResultante' | 'motivo'>,
  ) {
    const u = this.auth.usuario()!;
    const kardex = await this.kardexLocal(previo.id);
    const guardarKardex = (lista: MovimientoInventario[]) =>
      db.meta.put({ clave: `kardex:${previo.id}`, valor: JSON.stringify(lista) });
    await this.ejecutarSimple(
      [op],
      async () => {
        await db.repuestos.put(nuevo);
        await guardarKardex([
          { ...mov, id: op.id, ordenId: null, fecha: ahora(), usuario: { id: u.id, nombre: u.nombre } },
          ...kardex,
        ]);
      },
      () => this.detalleRepuesto(previo.id),
      async () => {
        await db.repuestos.put(previo);
        await guardarKardex(kardex);
      },
    );
  }

  private async kardexLocal(id: string): Promise<MovimientoInventario[]> {
    const m = await db.meta.get(`kardex:${id}`);
    return m ? JSON.parse(m.valor) : [];
  }

  /**
   * Igual que `ejecutar` pero para datos que no son órdenes: encola, aplica en
   * la copia local y, con conexión, sincroniza. Si el servidor rechaza, se
   * deshace el cambio local y se informa al usuario.
   */
  private async ejecutarSimple(
    ops: Operacion[],
    aplicarLocal: () => Promise<unknown>,
    refrescar: () => Promise<unknown>,
    deshacer: () => Promise<unknown>,
  ) {
    await this.sync.encolar(ops);
    await aplicarLocal();
    if (!this.conexion.enLinea()) return;

    const resultados = await this.sync.sincronizar();
    const fallo = ops.map((op) => resultados.get(op.id)).find((r) => r && !r.ok && !r.reintentar);
    if (fallo) {
      for (const op of ops) await this.sync.descartarConflicto(op.id);
      await deshacer();
      throw new Error(fallo.error ?? 'El servidor rechazó la operación');
    }
    if (ops.every((op) => resultados.get(op.id)?.ok) && !(await this.sync.hayPendientes())) {
      await refrescar().catch((err) => {
        if (!esSinConexion(err)) console.error(err);
      });
    }
  }

  // ============================================================ auxiliares

  private verificarEstadoCostos(o: OrdenTrabajo) {
    if (!ESTADOS_ABIERTOS.includes(o.estado)) {
      throw new Error('Los costos de una orden cerrada ya no se pueden modificar');
    }
  }

  /** RN-17: quitar un cargo no puede dejar el total por debajo de lo ya pagado. */
  private verificarTotalCubrePagos(o: OrdenTrabajo, montoQuitado: number) {
    if (ESTADOS_ADELANTO.includes(o.estado)) return; // RN-30: el presupuesto todavía se está armando
    const t = calcularTotales(o);
    if (t.total - montoQuitado < t.pagado - 0.001) {
      throw new Error(
        `No se puede quitar: el total quedaría por debajo de lo ya pagado (Bs ${t.pagado.toFixed(2)}). Anule el pago primero`,
      );
    }
  }


  /**
   * Encola, aplica localmente y, si hay conexión, sincroniza enseguida.
   * Devuelve la orden tal como quedó (del servidor si se pudo confirmar).
   */
  private async ejecutar(
    ops: Operacion[],
    ordenId: string,
    repuestoIds: string[],
    aplicarLocal: () => Promise<unknown>,
  ): Promise<OrdenTrabajo> {
    await this.sync.encolar(ops);
    await aplicarLocal();

    if (this.conexion.enLinea()) {
      const resultados = await this.sync.sincronizar();
      const fallo = ops.map((op) => resultados.get(op.id)).find((r) => r && !r.ok && !r.reintentar);

      if (fallo) {
        // El usuario está en la pantalla: se le informa ya en vez de dejar un conflicto.
        for (const op of ops) await this.sync.descartarConflicto(op.id);
        if (!(await this.sync.hayPendientes())) await this.sync.descargarSnapshot().catch(() => {});
        throw new Error(fallo.error ?? 'El servidor rechazó la operación');
      }
      if (ops.every((op) => resultados.get(op.id)?.ok)) {
        await this.refrescar(ordenId, repuestoIds);
      }
    }
    return (await db.ordenes.get(ordenId))!;
  }

  /** Trae del servidor la versión confirmada de lo que se acaba de modificar. */
  private async refrescar(ordenId: string, repuestoIds: string[]) {
    if (await this.sync.hayPendientes()) return;
    try {
      const orden = await firstValueFrom(this.ordenesApi.obtener(ordenId));
      await this.guardarOrdenes([orden]);
      for (const id of new Set(repuestoIds)) {
        const { repuesto } = await firstValueFrom(this.repuestosApi.detalle(id));
        await db.repuestos.put(repuesto);
      }
    } catch (err) {
      if (!esSinConexion(err)) console.error(err);
    }
  }

  private async leer<T>(
    remoto: () => Observable<T>,
    guardar: (valor: T) => Promise<unknown>,
    local: () => Promise<T>,
  ): Promise<T> {
    // Con cambios pendientes, la copia local es la más actual.
    if (this.conexion.enLinea() && !(await this.sync.hayPendientes())) {
      try {
        const valor = await firstValueFrom(remoto());
        await guardar(valor);
        return valor;
      } catch (err) {
        if (!esSinConexion(err)) throw err;
      }
    }
    return local();
  }

  /** Guarda órdenes del servidor sin perder el historial ya cacheado. */
  private async guardarOrdenes(ordenes: OrdenTrabajo[]) {
    const previas = await db.ordenes.bulkGet(ordenes.map((o) => o.id));
    await db.ordenes.bulkPut(
      ordenes.map((o, i) => ({ ...o, historial: o.historial ?? previas[i]?.historial, _pendiente: false })),
    );
    const vehiculos = ordenes.filter((o) => o.vehiculo).map((o) => o.vehiculo!);
    const clientes = ordenes.filter((o) => o.cliente).map((o) => o.cliente!);
    await db.vehiculos.bulkPut(vehiculos);
    await db.clientes.bulkPut(clientes);
  }

  private async moverStockLocal(repuestoId: string, cantidad: number) {
    await db.repuestos.where('id').equals(repuestoId).modify((r) => {
      r.stock = Math.round((r.stock + cantidad) * 100) / 100;
    });
  }

  private entradaHistorial(
    anterior: EstadoOrden | null,
    nuevo: EstadoOrden,
    comentario: string | null,
    fecha: string,
  ) {
    const u = this.auth.usuario()!;
    return {
      estadoAnterior: anterior,
      estadoNuevo: nuevo,
      comentario,
      fecha,
      usuario: { id: u.id, nombre: u.nombre },
    };
  }

  private verificarPermiso(o: OrdenTrabajo) {
    const u = this.auth.usuario()!;
    if (u.rol === 'MECANICO' && o.mecanicoId && o.mecanicoId !== u.id) {
      throw new Error('Esta orden está asignada a otro mecánico');
    }
  }

  private verificarEstadoRepuestos(o: OrdenTrabajo) {
    if (!ESTADOS_CON_REPUESTOS.includes(o.estado)) {
      throw new Error('Solo se pueden registrar repuestos durante el diagnóstico o la reparación');
    }
  }
}
