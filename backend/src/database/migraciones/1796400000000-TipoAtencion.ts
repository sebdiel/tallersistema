import { MigrationInterface, QueryRunner } from 'typeorm';

export class TipoAtencion1796400000000 implements MigrationInterface {
  async up(q: QueryRunner): Promise<void> {
    await q.query(
      `ALTER TABLE "ordenes_trabajo" ADD "tipo_atencion" varchar(20) NOT NULL DEFAULT 'REVISION'`,
    );
  }
  async down(q: QueryRunner): Promise<void> {
    await q.query('ALTER TABLE "ordenes_trabajo" DROP COLUMN "tipo_atencion"');
  }
}
