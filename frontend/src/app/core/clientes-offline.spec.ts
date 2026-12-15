import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { throwError } from 'rxjs';
import { ClientesApi, OrdenesApi, RepuestosApi, VehiculosApi } from './api.service';
import { AuthService } from './auth.service';
import { ConexionService } from './conexion.service';
import { DatosService } from './datos.service';
import { db } from './db';
import { SyncService } from './sync.service';

describe('Clientes y vehículos sin conexión', () => {
  const id = crypto.randomUUID();
  let enLinea = false;
  const sinRed = () => throwError(() => new HttpErrorResponse({ status: 0 }));
  const sync = {
    hayPendientes: async () => false,
    encolar: jasmine.createSpy('encolar').and.resolveTo(),
    sincronizar: async () => new Map(),
  };

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [
        DatosService,
        ...[OrdenesApi, RepuestosApi].map((provide) => ({ provide, useValue: {} })),
        { provide: ClientesApi, useValue: { buscar: sinRed, obtener: sinRed } },
        { provide: VehiculosApi, useValue: { buscar: sinRed, ficha: sinRed } },
        { provide: AuthService, useValue: { usuario: () => ({ id: 'u1', nombre: 'Admin', rol: 'ADMIN' }) } },
        { provide: SyncService, useValue: sync },
        { provide: ConexionService, useValue: { enLinea: () => enLinea } },
      ],
    });
    await db.clientes.put({ id, nombre: 'Zz Prueba Offline', telefono: '70000000', ciNit: null, email: null, direccion: null, activo: true });
  });
  afterEach(async () => {
    await db.clientes.where('nombre').startsWith('Zz ').delete();
  });

  for (const caso of [false, true]) {
    it(`lista y abre clientes desde el dispositivo (navegador ${caso ? 'cree que hay red' : 'sin red'})`, async () => {
      enLinea = caso;
      const s = TestBed.inject(DatosService);
      expect((await s.listarClientes('zz prueba')).some((c) => c.id === id)).toBeTrue();
      expect((await s.obtenerCliente(id)).nombre).toBe('Zz Prueba Offline');
    });
  }

  it('registra un cliente nuevo sin conexión y lo deja en la cola', async () => {
    enLinea = false;
    const s = TestBed.inject(DatosService);
    const nuevo = await s.guardarCliente(undefined, { nombre: 'Zz Nuevo', telefono: '71111111' });
    expect((await db.clientes.get(nuevo))?.nombre).toBe('Zz Nuevo');
    expect(sync.encolar).toHaveBeenCalled();
  });
});
