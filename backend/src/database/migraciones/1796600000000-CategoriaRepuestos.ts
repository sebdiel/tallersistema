import { MigrationInterface, QueryRunner } from 'typeorm';

/** Categoría del repuesto, para ver el stock y los indicadores agrupados. */
export class CategoriaRepuestos1796600000000 implements MigrationInterface {
  async up(q: QueryRunner): Promise<void> {
    await q.query(
      `ALTER TABLE "repuestos" ADD "categoria" varchar(20) NOT NULL DEFAULT 'OTROS'`,
    );
    // Clasifica los repuestos existentes por su nombre; el resto queda en OTROS.
    await q.query(`
      UPDATE "repuestos" SET "categoria" = CASE
        WHEN nombre ~* '(pastilla|balata|freno|disco|zapata)' THEN 'FRENOS'
        WHEN nombre ~* 'filtro' THEN 'FILTROS'
        WHEN nombre ~* '(aceite|lubric|grasa|atf|l[ií]quido de freno)' THEN 'LUBRICANTES'
        WHEN nombre ~* '(buj[ií]a|bobina|cable de buj)' THEN 'ENCENDIDO'
        WHEN nombre ~* '(amortiguador|r[oó]tula|terminal|bandeja|buje|espiral|muelle|resorte)' THEN 'SUSPENSION'
        WHEN nombre ~* '(embrague|cruceta|card[aá]n|palier|guardapolvo|caja|homocin)' THEN 'TRANSMISION'
        WHEN nombre ~* '(bater[ií]a|alternador|arranque|foco|fusible|sensor|rel[eé])' THEN 'ELECTRICO'
        WHEN nombre ~* '(radiador|refrigerante|termostato|bomba de agua|anticongelante|ventilador)' THEN 'REFRIGERACION'
        WHEN nombre ~* '(correa|empaque|junta|pist[oó]n|anillo|v[aá]lvula|distribuci)' THEN 'MOTOR'
        WHEN nombre ~* '(espejo|faro|parachoque|guardabarro|manija|puerta|parabrisas|plumilla)' THEN 'CARROCERIA'
        ELSE 'OTROS' END`);
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query('ALTER TABLE "repuestos" DROP COLUMN "categoria"');
  }
}
