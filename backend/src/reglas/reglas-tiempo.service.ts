import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, Not, Repository } from 'typeorm';
import { formatoNumero } from '../ordenes/ordenes.service';
import { Alerta, TipoAlerta } from './alerta.entity';

const TZ = 'America/La_Paz';
/** Días sin cambios de estado para considerar una orden estancada. */
export const DIAS_ESTANCADA = 3;
/** Como máximo un recálculo por taller en este intervalo. */
const INTERVALO_MS = 60_000;

const ETAPA: Record<string, string> = {
  RECIBIDO: 'Recibido',
  EN_DIAGNOSTICO: 'Diagnóstico',
  EN_REPARACION: 'En trabajo',
};

/** "Toyota Corolla (1004TST) de Ana": más fácil de reconocer que solo la placa. */
export function vehiculoDe(f: {
  marca?: string | null;
  modelo?: string | null;
  placa: string;
  cliente?: string | null;
}) {
  const nombre = [f.marca, f.modelo]
    .map((x) => x?.trim())
    .filter(Boolean)
    .join(' ');
  const vehiculo = nombre ? `${nombre} (${f.placa})` : f.placa;
  return f.cliente ? `${vehiculo} de ${f.cliente}` : vehiculo;
}

/** Columnas comunes para describir el vehículo y su dueño. */
const DATOS_VEHICULO = `v.placa, v.marca, v.modelo, c.nombre AS cliente`;
const UNIR_VEHICULO = `JOIN vehiculos v ON v.id = o.vehiculo_id JOIN clientes c ON c.id = o.cliente_id`;

interface Aviso {
  referenciaId: string;
  mensaje: string;
}

/**
 * Reglas que dependen del paso del tiempo (nadie toca la orden, pero el
 * vehículo se atrasa). Se recalculan al consultar las notificaciones: abren
 * los avisos que corresponden y cierran solos los que ya no aplican.
 */
@Injectable()
export class ReglasTiempoService {
  private readonly logger = new Logger(ReglasTiempoService.name);
  private readonly ultimaRevision = new Map<string, number>();

  constructor(
    private readonly db: DataSource,
    @InjectRepository(Alerta) private readonly alertas: Repository<Alerta>,
  ) {}

  /** Recalcula los avisos del taller si pasó el intervalo mínimo. */
  async revisar(tallerId: string, forzar = false): Promise<void> {
    const ahora = Date.now();
    if (
      !forzar &&
      ahora - (this.ultimaRevision.get(tallerId) ?? 0) < INTERVALO_MS
    )
      return;
    this.ultimaRevision.set(tallerId, ahora);
    try {
      const [atrasadas, manana, estancadas, cobros] = await Promise.all([
        this.atrasadas(tallerId),
        this.manana(tallerId),
        this.estancadas(tallerId),
        this.cobros(tallerId),
      ]);
      await this.sincronizar(tallerId, TipoAlerta.ENTREGA_ATRASADA, atrasadas);
      await this.sincronizar(tallerId, TipoAlerta.ENTREGA_MANANA, manana);
      await this.sincronizar(tallerId, TipoAlerta.ORDEN_ESTANCADA, estancadas);
      await this.sincronizar(tallerId, TipoAlerta.COBRO_PENDIENTE, cobros);
      await this.actualizarTerminadas(tallerId);
    } catch (err) {
      this.ultimaRevision.delete(tallerId);
      this.logger.error('Error revisando avisos por tiempo', err as Error);
    }
  }

  /** La fecha prometida ya pasó y el vehículo no se entregó. */
  private async atrasadas(tallerId: string): Promise<Aviso[]> {
    const filas = await this.db.query(
      `SELECT o.id, o.numero, ${DATOS_VEHICULO},
              ((now() AT TIME ZONE '${TZ}')::date - o.fecha_entrega_estimada) AS dias
         FROM ordenes_trabajo o ${UNIR_VEHICULO}
        WHERE o.taller_id = $1
          AND o.estado IN ('RECIBIDO', 'EN_DIAGNOSTICO', 'EN_REPARACION', 'TERMINADO')
          AND o.fecha_entrega_estimada < (now() AT TIME ZONE '${TZ}')::date`,
      [tallerId],
    );
    return filas.map((f: any) => ({
      referenciaId: f.id,
      mensaje: `${vehiculoDe(f)} debía entregarse ${
        Number(f.dias) === 1 ? 'ayer' : `hace ${f.dias} días`
      } · ${formatoNumero(f.numero)}`,
    }));
  }

  /** Un solo aviso por taller con los vehículos que se entregan mañana. */
  private async manana(tallerId: string): Promise<Aviso[]> {
    const filas = await this.db.query(
      `SELECT v.placa, v.marca, v.modelo
         FROM ordenes_trabajo o JOIN vehiculos v ON v.id = o.vehiculo_id
        WHERE o.taller_id = $1
          AND o.estado IN ('RECIBIDO', 'EN_DIAGNOSTICO', 'EN_REPARACION', 'TERMINADO')
          AND o.fecha_entrega_estimada = (now() AT TIME ZONE '${TZ}')::date + 1
        ORDER BY o.numero`,
      [tallerId],
    );
    if (!filas.length) return [];
    const placas = filas.map((f: any) => vehiculoDe(f)).join(', ');
    return [
      {
        referenciaId: tallerId,
        mensaje: `Mañana se ${filas.length === 1 ? 'entrega 1 vehículo' : `entregan ${filas.length} vehículos`}: ${placas}`,
      },
    ];
  }

  /** Órdenes abiertas sin cambios de estado desde hace DIAS_ESTANCADA días o más. */
  private async estancadas(tallerId: string): Promise<Aviso[]> {
    const filas = await this.db.query(
      `SELECT o.id, o.numero, o.estado, ${DATOS_VEHICULO},
              EXTRACT(DAY FROM now() - COALESCE(
                (SELECT MAX(h.fecha) FROM orden_historial_estados h WHERE h.orden_id = o.id),
                o.fecha_ingreso))::int AS dias
         FROM ordenes_trabajo o ${UNIR_VEHICULO}
        WHERE o.taller_id = $1 AND o.estado IN ('RECIBIDO', 'EN_DIAGNOSTICO', 'EN_REPARACION')`,
      [tallerId],
    );
    return filas
      .filter((f: any) => Number(f.dias) >= DIAS_ESTANCADA)
      .map((f: any) => ({
        referenciaId: f.id,
        mensaje: `${vehiculoDe(f)} lleva ${f.dias} días en ${ETAPA[f.estado] ?? f.estado} · ${formatoNumero(f.numero)}`,
      }));
  }

  /** Órdenes entregadas a crédito que todavía tienen saldo. */
  private async cobros(tallerId: string): Promise<Aviso[]> {
    const filas = await this.db.query(
      `SELECT * FROM (
         SELECT o.id, o.numero, ${DATOS_VEHICULO},
                COALESCE((SELECT SUM(cantidad * precio_unitario) FROM orden_repuestos WHERE orden_id = o.id), 0)
              + COALESCE((SELECT SUM(monto) FROM orden_mano_obra WHERE orden_id = o.id), 0)
              + COALESCE((SELECT SUM(cantidad * precio_unitario) FROM orden_repuestos_externos WHERE orden_id = o.id), 0)
              - o.descuento
              - COALESCE((SELECT SUM(monto) FROM pagos WHERE orden_id = o.id AND NOT anulado), 0) AS saldo
           FROM ordenes_trabajo o
           JOIN vehiculos v ON v.id = o.vehiculo_id
           JOIN clientes c ON c.id = o.cliente_id
          WHERE o.taller_id = $1 AND o.estado = 'ENTREGADO') t
        WHERE saldo > 0.009`,
      [tallerId],
    );
    return filas.map((f: any) => ({
      referenciaId: f.id,
      mensaje: `${f.cliente} debe Bs ${Number(f.saldo).toFixed(2)} por su ${vehiculoDe({ ...f, cliente: null })} (entregado a crédito) · ${formatoNumero(f.numero)}`,
    }));
  }

  /** Los avisos de "vehículo listo" muestran marca, modelo, placa y dueño. */
  private async actualizarTerminadas(tallerId: string) {
    const filas = await this.db.query(
      `SELECT a.id, o.numero, ${DATOS_VEHICULO}
         FROM alertas a
         JOIN ordenes_trabajo o ON o.id = a.referencia_id
         ${UNIR_VEHICULO}
        WHERE a.taller_id = $1 AND a.tipo = 'ORDEN_TERMINADA' AND NOT a.resuelta`,
      [tallerId],
    );
    for (const f of filas) {
      await this.alertas.update(f.id, {
        mensaje: `${vehiculoDe(f)} está listo: avisar al cliente para el recojo · ${formatoNumero(f.numero)}`,
      });
    }
  }

  /** Abre o actualiza los avisos vigentes y cierra los que ya no aplican. */
  private async sincronizar(
    tallerId: string,
    tipo: TipoAlerta,
    avisos: Aviso[],
  ) {
    for (const a of avisos) {
      await this.alertas
        .createQueryBuilder()
        .insert()
        .values({
          tallerId,
          tipo,
          referenciaId: a.referenciaId,
          mensaje: a.mensaje,
        })
        .orUpdate(['mensaje'], ['tipo', 'referencia_id'], {
          indexPredicate: 'resuelta = false',
        })
        .execute();
    }
    const vigentes = avisos.map((a) => a.referenciaId);
    await this.alertas.update(
      {
        tallerId,
        tipo,
        resuelta: false,
        ...(vigentes.length ? { referenciaId: Not(In(vigentes)) } : {}),
      },
      { resuelta: true, resueltaEn: new Date() },
    );
  }
}
