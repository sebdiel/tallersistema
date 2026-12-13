import { MigrationInterface, QueryRunner } from 'typeorm';

export class CompatibilidadRepuestos1796500000000 implements MigrationInterface {
  async up(q: QueryRunner): Promise<void> {
    await q.query(
      'ALTER TABLE "repuestos" ADD "marca_vehiculo" varchar(60), ADD "modelo_vehiculo" varchar(80)',
    );
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(
      'ALTER TABLE "repuestos" DROP COLUMN "modelo_vehiculo", DROP COLUMN "marca_vehiculo"',
    );
  }
}
