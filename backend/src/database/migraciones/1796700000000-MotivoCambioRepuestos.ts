import { MigrationInterface, QueryRunner } from 'typeorm';

/** RN-29: motivo al corregir cantidad o precio de un repuesto del inventario en la OT. */
export class MotivoCambioRepuestos1796700000000 implements MigrationInterface {
  async up(q: QueryRunner): Promise<void> {
    await q.query(
      'ALTER TABLE "orden_repuestos" ADD "motivo_cambio" varchar(200)',
    );
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query('ALTER TABLE "orden_repuestos" DROP COLUMN "motivo_cambio"');
  }
}
