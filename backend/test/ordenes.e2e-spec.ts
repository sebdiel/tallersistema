import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { DataSource } from 'typeorm';
import * as request from 'supertest';

jest.setTimeout(90000);

describe('Flujo real de órdenes con PostgreSQL aislado', () => {
  let app: INestApplication;
  let token: string;
  let adminId: string;
  let clienteId: string;
  let vehiculoId: string;
  let ordenId: string;
  let repuestoId: string;
  let externoId: string;

  const api = () => request(app.getHttpServer());
  const auth = () => `Bearer ${token}`;
  const estado = (nuevo: string, comentario?: string) =>
    api()
      .post(`/api/ordenes/${ordenId}/estado`)
      .set('Authorization', auth())
      .send({ estado: nuevo, ...(comentario ? { comentario } : {}) });

  beforeAll(async () => {
    if (
      process.env.E2E_ISOLATED !== 'true' ||
      process.env.DB_NAME !== 'motoraapp_e2e' ||
      process.env.DB_HOST !== '127.0.0.1'
    ) {
      throw new Error(
        'Use npm run test:e2e: solo se permite la base temporal de pruebas',
      );
    }
    const { default: migrations } = await import('../src/database/data-source');
    await migrations.initialize();
    try {
      await migrations.runMigrations({ transaction: 'all' });
    } finally {
      await migrations.destroy();
    }
    const { AppModule } = await import('../src/app.module');
    const module = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = module.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.init();
  });

  afterAll(async () => {
    if (app) await app.close();
  });

  it('aplica todas las migraciones sobre una base vacía', async () => {
    const pendientes = await app.get(DataSource).showMigrations();
    expect(pendientes).toBe(false);
  });

  it('protege la API y permite iniciar sesión al administrador', async () => {
    await api().get('/api/ordenes').expect(401);
    const r = await api()
      .post('/api/auth/login')
      .send({
        email: process.env.SEED_ADMIN_EMAIL,
        password: process.env.SEED_ADMIN_PASSWORD,
      })
      .expect(200);
    token = r.body.accessToken;
    adminId = r.body.usuario.id;
    expect(token).toBeTruthy();
  });

  it('registra cliente, vehículo, inventario y recepción', async () => {
    let r = await api()
      .post('/api/clientes')
      .set('Authorization', auth())
      .send({ nombre: 'Cliente de pruebas', telefono: '70000000' })
      .expect(201);
    clienteId = r.body.id;
    r = await api()
      .post('/api/vehiculos')
      .set('Authorization', auth())
      .send({
        clienteId,
        placa: '1234ABC',
        marca: 'Toyota',
        modelo: 'Corolla',
        kilometraje: 1000,
      })
      .expect(201);
    vehiculoId = r.body.id;
    r = await api()
      .post('/api/repuestos')
      .set('Authorization', auth())
      .send({
        codigo: 'TEST-01',
        nombre: 'Pastillas de prueba',
        stock: 5,
        precioCompra: 60,
        precioVenta: 100,
      })
      .expect(201);
    repuestoId = r.body.id;
    r = await api()
      .post('/api/ordenes')
      .set('Authorization', auth())
      .send({
        vehiculoId,
        kilometrajeIngreso: 1000,
        problemaReportado: 'Ruido al frenar',
        costoEstimado: 300,
      })
      .expect(201);
    ordenId = r.body.id;
    expect(r.body.estado).toBe('RECIBIDO');
  });

  it('rechaza otra orden abierta del mismo vehículo y no acepta adelantos', async () => {
    await api()
      .post('/api/ordenes')
      .set('Authorization', auth())
      .send({
        vehiculoId,
        kilometrajeIngreso: 1000,
        problemaReportado: 'Orden duplicada',
      })
      .expect(409);
    const r = await api()
      .post(`/api/ordenes/${ordenId}/pagos`)
      .set('Authorization', auth())
      .send({ monto: 50, metodo: 'EFECTIVO' })
      .expect(400);
    expect(r.body.message).toMatch(/adelantos/);
  });

  it('exige asignación y diagnóstico antes de reparar', async () => {
    await estado('EN_DIAGNOSTICO').expect(400);
    await api()
      .patch(`/api/ordenes/${ordenId}/mecanico`)
      .set('Authorization', auth())
      .send({ mecanicoId: adminId })
      .expect(200);
    await estado('EN_DIAGNOSTICO').expect(201);
    await estado('EN_REPARACION').expect(400);
    await api()
      .patch(`/api/ordenes/${ordenId}`)
      .set('Authorization', auth())
      .send({ diagnostico: 'Pastillas gastadas; sustituirlas' })
      .expect(200);
  });

  it('arma presupuesto y descuenta stock sin mezclar mano de obra', async () => {
    await api()
      .post(`/api/ordenes/${ordenId}/repuestos`)
      .set('Authorization', auth())
      .send({ repuestoId, cantidad: 1 })
      .expect(201);
    let r = await api()
      .post(`/api/ordenes/${ordenId}/externos`)
      .set('Authorization', auth())
      .send({
        descripcion: 'Espejo comprado afuera',
        origen: 'TALLER',
        cantidad: 1,
        costoUnitario: 80,
        precioUnitario: 100,
      })
      .expect(201);
    externoId = r.body.externos[0].id;
    r = await api()
      .post(`/api/ordenes/${ordenId}/mano-obra`)
      .set('Authorization', auth())
      .send({ descripcion: 'Instalación y revisión', monto: 70 })
      .expect(201);
    expect(r.body.totales.total).toBe(270);
    const stock = await api()
      .get('/api/repuestos')
      .set('Authorization', auth())
      .expect(200);
    expect(
      stock.body.find((p: { id: string }) => p.id === repuestoId).stock,
    ).toBe(4);
  });

  it('guarda presupuesto y exige motivo al corregir precio', async () => {
    let r = await estado('EN_REPARACION').expect(201);
    expect(r.body.presupuestoAprobado).toBe(270);
    await api()
      .patch(`/api/ordenes/${ordenId}/externos/${externoId}`)
      .set('Authorization', auth())
      .send({ precioUnitario: 120 })
      .expect(400);
    r = await api()
      .patch(`/api/ordenes/${ordenId}/externos/${externoId}`)
      .set('Authorization', auth())
      .send({ precioUnitario: 120, motivo: 'La tienda corrigió el precio' })
      .expect(200);
    expect(r.body.totales.total).toBe(290);
    expect(r.body.presupuestoAprobado).toBe(270);
  });

  it('edita la cantidad de un repuesto del inventario y ajusta el stock', async () => {
    let o = await api()
      .get(`/api/ordenes/${ordenId}`)
      .set('Authorization', auth())
      .expect(200);
    const linea = o.body.repuestos[0];
    const ruta = `/api/ordenes/${ordenId}/repuestos/${linea.id}`;
    const stock = async () =>
      (
        await api()
          .get(`/api/repuestos/${repuestoId}`)
          .set('Authorization', auth())
          .expect(200)
      ).body.repuesto.stock;
    o = await api()
      .patch(ruta)
      .set('Authorization', auth())
      .send({ cantidad: 2 })
      .expect(200); // sin motivo
    expect(o.body.repuestos[0]).toMatchObject({
      cantidad: 2,
      motivoCambio: null,
    });
    expect(await stock()).toBe(3);
    o = await api()
      .patch(ruta)
      .set('Authorization', auth())
      .send({ cantidad: 2, motivo: 'Se usó otra unidad' })
      .expect(200);
    expect(o.body.repuestos[0].motivoCambio).toBe('Se usó otra unidad');
    await api()
      .patch(ruta)
      .set('Authorization', auth())
      .send({ cantidad: 99, motivo: 'Demasiado' })
      .expect(409);
    await api()
      .patch(ruta)
      .set('Authorization', auth())
      .send({ cantidad: 1, motivo: 'Se devolvió la unidad' })
      .expect(200);
    expect(await stock()).toBe(4);
  });

  it('termina, cobra el saldo y entrega la orden cerrada', async () => {
    await estado('TERMINADO').expect(201);
    await api()
      .post(`/api/ordenes/${ordenId}/pagos`)
      .set('Authorization', auth())
      .send({ monto: 291, metodo: 'EFECTIVO' })
      .expect(400);
    const r = await api()
      .post(`/api/ordenes/${ordenId}/pagos`)
      .set('Authorization', auth())
      .send({ monto: 290, metodo: 'EFECTIVO' })
      .expect(201);
    expect(r.body.totales.saldo).toBe(0);
    const entregada = await estado('ENTREGADO').expect(201);
    expect(entregada.body.fechaEntrega).toBeTruthy();
    await estado('EN_REPARACION').expect(400);
    await api()
      .post(`/api/ordenes/${ordenId}/mano-obra`)
      .set('Authorization', auth())
      .send({ descripcion: 'Cargo posterior', monto: 10 })
      .expect(400);
  });

  it('guarda, busca y permite corregir la marca y el modelo compatibles del repuesto', async () => {
    const r = await api()
      .post('/api/repuestos')
      .set('Authorization', auth())
      .send({
        codigo: 'COMP-01',
        nombre: 'Filtro compatible',
        marca: 'Bosch',
        marcaVehiculo: ' Toyota ',
        modeloVehiculo: ' Corolla ',
        stock: 2,
      })
      .expect(201);
    expect(r.body).toMatchObject({
      marca: 'Bosch',
      marcaVehiculo: 'Toyota',
      modeloVehiculo: 'Corolla',
    });
    const encontrados = await api()
      .get('/api/repuestos')
      .query({ q: 'corolla toyota' })
      .set('Authorization', auth())
      .expect(200);
    expect(encontrados.body.map((p: { id: string }) => p.id)).toEqual([
      r.body.id,
    ]);
    await api()
      .patch(`/api/repuestos/${r.body.id}`)
      .set('Authorization', auth())
      .send({ modeloVehiculo: 'Yaris' })
      .expect(200);
    const actualizado = await api()
      .get(`/api/repuestos/${r.body.id}`)
      .set('Authorization', auth())
      .expect(200);
    expect(actualizado.body.repuesto.modeloVehiculo).toBe('Yaris');
    await api()
      .patch(`/api/repuestos/${r.body.id}`)
      .set('Authorization', auth())
      .send({ marcaVehiculo: '', modeloVehiculo: '' })
      .expect(200);
    const sinCompatibilidad = await api()
      .get(`/api/repuestos/${r.body.id}`)
      .set('Authorization', auth())
      .expect(200);
    expect(sinCompatibilidad.body.repuesto).toMatchObject({
      marcaVehiculo: null,
      modeloVehiculo: null,
    });
    await api()
      .post('/api/repuestos')
      .set('Authorization', auth())
      .send({
        codigo: 'COMP-02',
        nombre: 'Filtro inválido',
        modeloVehiculo: 'x'.repeat(81),
      })
      .expect(400);
  });

  it('permite trabajo directo sin diagnóstico y rechaza volver a revisión', async () => {
    let r = await api()
      .post('/api/ordenes')
      .set('Authorization', auth())
      .send({
        vehiculoId,
        kilometrajeIngreso: 1000,
        problemaReportado: 'Cambio de aceite',
        tipoAtencion: 'DIRECTO',
      })
      .expect(201);
    const id = r.body.id;
    const cambiar = (estado: string) =>
      api()
        .post(`/api/ordenes/${id}/estado`)
        .set('Authorization', auth())
        .send({ estado });
    await cambiar('EN_REPARACION').expect(400);
    await api()
      .patch(`/api/ordenes/${id}/mecanico`)
      .set('Authorization', auth())
      .send({ mecanicoId: adminId })
      .expect(200);
    r = await cambiar('EN_REPARACION').expect(201);
    expect(r.body.diagnostico).toBeNull();
    expect(r.body.tipoAtencion).toBe('DIRECTO');
    await api()
      .patch(`/api/ordenes/${id}`)
      .set('Authorization', auth())
      .send({ tipoAtencion: 'DIRECTO' })
      .expect(400);
    await cambiar('EN_DIAGNOSTICO').expect(400);
  });

  it('clasifica repuestos por categoría y la refleja en los indicadores', async () => {
    const r = await api()
      .post('/api/repuestos')
      .set('Authorization', auth())
      .send({
        codigo: 'CAT-01',
        nombre: 'Amortiguador delantero',
        categoria: 'SUSPENSION',
        stock: 3,
        precioCompra: 100,
      })
      .expect(201);
    expect(r.body.categoria).toBe('SUSPENSION');
    await api()
      .post('/api/repuestos')
      .set('Authorization', auth())
      .send({
        codigo: 'CAT-02',
        nombre: 'Categoría inválida',
        categoria: 'INVENTADA',
      })
      .expect(400);
    const sinCategoria = await api()
      .post('/api/repuestos')
      .set('Authorization', auth())
      .send({ codigo: 'CAT-03', nombre: 'Tornillo suelto' })
      .expect(201);
    expect(sinCategoria.body.categoria).toBe('OTROS');
    const busqueda = await api()
      .get('/api/repuestos?q=suspension')
      .set('Authorization', auth())
      .expect(200);
    expect(busqueda.body.map((x: { codigo: string }) => x.codigo)).toContain(
      'CAT-01',
    );

    const hoy = new Date().toISOString().slice(0, 10);
    const d = await api()
      .get(`/api/dashboard?desde=${hoy}&hasta=${hoy}`)
      .set('Authorization', auth())
      .expect(200);
    const susp = d.body.inventarioPorCategoria.find(
      (c: { categoria: string }) => c.categoria === 'SUSPENSION',
    );
    expect(susp).toMatchObject({ productos: 1, unidades: 3, valor: 300 });
    expect(Array.isArray(d.body.tiposAtencion)).toBe(true);
    expect(
      d.body.tiposAtencion.some((t: { tipo: string }) => t.tipo === 'DIRECTO'),
    ).toBe(true);
    expect(d.body.resumen).toHaveProperty('puntualidad');
    expect(d.body.resumen).toHaveProperty('entregasConFecha');
  });

  it('genera y cierra solos los avisos de atraso, entrega mañana, orden estancada y cobro pendiente', async () => {
    const db = app.get(DataSource);
    const listar = async () =>
      (await api().get('/api/alertas').set('Authorization', auth()).expect(200))
        .body as { tipo: string; mensaje: string; referenciaId: string }[];
    // Orden abierta del trabajo directo: atrasada y sin movimientos desde hace 5 días.
    const [abierta] = await db.query(
      `SELECT id FROM ordenes_trabajo WHERE vehiculo_id = $1 AND estado = 'EN_REPARACION'`,
      [vehiculoId],
    );
    await db.query(
      `UPDATE ordenes_trabajo SET fecha_entrega_estimada = CURRENT_DATE - 2 WHERE id = $1`,
      [abierta.id],
    );
    await db.query(
      `UPDATE orden_historial_estados SET fecha = now() - interval '5 days' WHERE orden_id = $1`,
      [abierta.id],
    );
    // Otro vehículo que se entrega mañana.
    const v2 = await api()
      .post('/api/vehiculos')
      .set('Authorization', auth())
      .send({
        clienteId,
        placa: '7777ZZZ',
        marca: 'Nissan',
        modelo: 'Sentra',
        kilometraje: 100,
      })
      .expect(201);
    const manana = await api()
      .post('/api/ordenes')
      .set('Authorization', auth())
      .send({
        vehiculoId: v2.body.id,
        kilometrajeIngreso: 100,
        problemaReportado: 'Revisión',
      })
      .expect(201);
    await db.query(
      `UPDATE ordenes_trabajo SET fecha_entrega_estimada = (now() AT TIME ZONE 'America/La_Paz')::date + 1 WHERE id = $1`,
      [manana.body.id],
    );
    // La orden entregada queda con saldo (como una entrega a crédito).
    await db.query(
      `INSERT INTO orden_mano_obra (id, orden_id, descripcion, monto, usuario_id) VALUES (gen_random_uuid(), $1, 'Ajuste', 40, $2)`,
      [ordenId, adminId],
    );

    const avisos = await listar();
    const tipo = (t: string) => avisos.filter((a) => a.tipo === t);
    expect(tipo('ENTREGA_ATRASADA')).toEqual([
      expect.objectContaining({
        referenciaId: abierta.id,
        mensaje: expect.stringContaining('hace 2 días'),
      }),
    ]);
    expect(tipo('ORDEN_ESTANCADA')[0].mensaje).toContain(
      'lleva 5 días en En trabajo',
    );
    expect(tipo('ENTREGA_MANANA')[0].mensaje).toContain(
      'Nissan Sentra (7777ZZZ)',
    );
    expect(tipo('COBRO_PENDIENTE')[0].mensaje).toContain('Bs 40.00');

    // Al corregirse la situación, los avisos se cierran solos.
    await db.query(
      `UPDATE ordenes_trabajo SET fecha_entrega_estimada = NULL WHERE id IN ($1, $2)`,
      [abierta.id, manana.body.id],
    );
    await db.query(
      `DELETE FROM orden_mano_obra WHERE orden_id = $1 AND descripcion = 'Ajuste'`,
      [ordenId],
    );
    const { ReglasTiempoService } =
      await import('../src/reglas/reglas-tiempo.service');
    await app
      .get(ReglasTiempoService)
      .revisar(
        (
          await db.query(
            `SELECT taller_id FROM ordenes_trabajo WHERE id = $1`,
            [ordenId],
          )
        )[0].taller_id,
        true,
      );
    const despues = (await listar()).map((a) => a.tipo);
    expect(despues).not.toContain('ENTREGA_ATRASADA');
    expect(despues).not.toContain('ENTREGA_MANANA');
    expect(despues).not.toContain('COBRO_PENDIENTE');
    expect(despues).toContain('ORDEN_ESTANCADA');
  });
});
