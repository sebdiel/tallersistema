import { MigrationInterface, QueryRunner } from 'typeorm';

/** Nuevos avisos: entrega atrasada, entrega mañana, orden estancada y cobro pendiente. */
export class AlertasPorTiempo1796800000000 implements MigrationInterface {
  async up(q: QueryRunner): Promise<void> {
    for (const valor of [
      'ENTREGA_ATRASADA',
      'ENTREGA_MANANA',
      'ORDEN_ESTANCADA',
      'COBRO_PENDIENTE',
    ]) {
      await q.query(
        `ALTER TYPE "public"."alertas_tipo_enum" ADD VALUE IF NOT EXISTS '${valor}'`,
      );
    }
  }

  async down(q: QueryRunner): Promise<void> {
    // PostgreSQL no permite quitar valores de un enum: se eliminan las alertas de esos tipos.
    await q.query(
      `DELETE FROM "alertas" WHERE "tipo"::text IN ('ENTREGA_ATRASADA', 'ENTREGA_MANANA', 'ORDEN_ESTANCADA', 'COBRO_PENDIENTE')`,
    );
  }
}
