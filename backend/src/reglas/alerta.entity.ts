import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

export enum TipoAlerta {
  /** RN-12: repuesto en o por debajo del stock mínimo. */
  STOCK_BAJO = 'STOCK_BAJO',
  /** RN-13: vehículo listo, hay que avisar al cliente. */
  ORDEN_TERMINADA = 'ORDEN_TERMINADA',
  /** HU-27: suscripción por vencer o en período de gracia. */
  SUSCRIPCION = 'SUSCRIPCION',
  /** La fecha de entrega prometida ya pasó y el vehículo sigue en el taller. */
  ENTREGA_ATRASADA = 'ENTREGA_ATRASADA',
  /** Vehículos que se entregan mañana (una alerta por taller). */
  ENTREGA_MANANA = 'ENTREGA_MANANA',
  /** Orden sin cambios de estado desde hace varios días. */
  ORDEN_ESTANCADA = 'ORDEN_ESTANCADA',
  /** Orden entregada con saldo pendiente (entrega a crédito). */
  COBRO_PENDIENTE = 'COBRO_PENDIENTE',
}

/** Avisos que solo ve el administrador. */
export const ALERTAS_SOLO_ADMIN: TipoAlerta[] = [
  TipoAlerta.ENTREGA_ATRASADA,
  TipoAlerta.ORDEN_ESTANCADA,
  TipoAlerta.COBRO_PENDIENTE,
];

/** Alertas generadas automáticamente por el motor de reglas. */
@Entity('alertas')
// Como máximo una alerta abierta por tipo y referencia (evita duplicados).
@Index('uq_alerta_abierta', ['tipo', 'referenciaId'], {
  unique: true,
  where: 'resuelta = false',
})
export class Alerta {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'taller_id', type: 'uuid' })
  tallerId: string;

  @Column({ type: 'enum', enum: TipoAlerta })
  tipo: TipoAlerta;

  @Column({ type: 'varchar', length: 300 })
  mensaje: string;

  /** Id del repuesto u orden que originó la alerta. */
  @Column({ name: 'referencia_id', type: 'uuid' })
  referenciaId: string;

  @Column({ default: false })
  resuelta: boolean;

  @Column({ name: 'resuelta_en', type: 'timestamptz', nullable: true })
  resueltaEn: Date | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}
