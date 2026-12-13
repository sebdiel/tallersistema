import { MigrationInterface, QueryRunner } from 'typeorm';

export class FotosRecepcion1796300000000 implements MigrationInterface {
  async up(q: QueryRunner): Promise<void> {
    await q.query('ALTER TABLE "ordenes_trabajo" ADD "fotos_recepcion" jsonb');
  }
  async down(q: QueryRunner): Promise<void> {
    await q.query(
      'ALTER TABLE "ordenes_trabajo" DROP COLUMN "fotos_recepcion"',
    );
  }
}
