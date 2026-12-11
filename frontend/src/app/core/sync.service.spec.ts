import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { SyncApi } from './api.service';
import { AuthService } from './auth.service';
import { ConexionService } from './conexion.service';
import { Conflicto, db } from './db';
import { SyncService } from './sync.service';

describe('Conflictos de sincronización en IndexedDB', () => {
  let sync: SyncService;
  const usuario = signal({ id: 'usuario-prueba' });
  const conflicto = (id: string, fecha: string, usuarioId = 'usuario-prueba'): Conflicto => ({
    id, usuarioId, creadaEn: fecha, detectadoEn: fecha, tipo: 'orden.estado',
    datos: {}, descripcion: 'Cambio de estado', error: 'Diagnóstico obligatorio',
  });
  beforeEach(async () => {
    usuario.set({ id: 'usuario-prueba' });
    TestBed.configureTestingModule({ providers: [
      SyncService,
      { provide: SyncApi, useValue: {} },
      { provide: AuthService, useValue: { usuario, autenticado: () => true } },
      { provide: ConexionService, useValue: { enLinea: signal(false) } },
    ] });
    sync = TestBed.inject(SyncService);
    // Karma usa su propio origen: no comparte IndexedDB con la app del taller.
    await db.conflictos.clear();
  });
  afterEach(async () => { await db.conflictos.clear(); });

  it('muestra los conflictos existentes sin exigir un índice de creadaEn', async () => {
    await db.conflictos.bulkPut([
      conflicto('nuevo', '2026-11-26T12:00:00Z'),
      conflicto('anterior', '2026-11-25T12:00:00Z'),
    ]);
    expect((await sync.listarConflictos()).map(c => c.id)).toEqual(['anterior', 'nuevo']);
  });

  it('el contador y la lista incluyen solamente los conflictos del usuario actual', async () => {
    await db.conflictos.bulkPut([
      conflicto('propio', '2026-11-26T12:00:00Z'),
      conflicto('ajeno', '2026-11-26T12:00:00Z', 'otro-usuario'),
    ]);
    await sync.encolar([]);
    expect(sync.conflictos()).toBe(1);
    expect((await sync.listarConflictos()).map(c => c.id)).toEqual(['propio']);
    expect(await db.conflictos.count()).toBe(2);
  });

  it('al reconocer un conflicto actualiza la lista y conserva los de otras sesiones', async () => {
    await db.conflictos.bulkPut([
      conflicto('propio', '2026-11-26T12:00:00Z'),
      conflicto('ajeno', '2026-11-26T12:00:00Z', 'otro-usuario'),
    ]);
    await sync.descartarConflicto('propio');
    expect(sync.conflictos()).toBe(0);
    expect(await sync.listarConflictos()).toEqual([]);
    expect(await db.conflictos.get('ajeno')).toBeDefined();
  });
});
