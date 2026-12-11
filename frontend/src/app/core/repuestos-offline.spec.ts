import { TestBed } from '@angular/core/testing';
import { ClientesApi, OrdenesApi, RepuestosApi, VehiculosApi } from './api.service';
import { AuthService } from './auth.service';
import { ConexionService } from './conexion.service';
import { DatosService } from './datos.service';
import { db } from './db';
import { Repuesto } from './models';
import { SyncService } from './sync.service';

describe('Búsqueda de repuestos compatibles sin conexión', () => {
  const id = 'compatibilidad-' + crypto.randomUUID();
  afterEach(async () => { await db.repuestos.delete(id); });

  it('encuentra marca y modelo entre campos distintos sin consultar la API', async () => {
    const api = jasmine.createSpyObj('RepuestosApi', ['buscar']);
    TestBed.configureTestingModule({ providers: [DatosService,
      ...[ClientesApi, OrdenesApi, VehiculosApi, AuthService, SyncService].map(provide => ({ provide, useValue: {} })),
      { provide: RepuestosApi, useValue: api },
      { provide: ConexionService, useValue: { enLinea: () => false } },
    ] });
    await db.repuestos.put({ id, codigo: id, nombre: 'Filtro', marca: 'Bosch', marcaVehiculo: 'Toyota',
      modeloVehiculo: 'Corolla', stock: 2, stockMinimo: 1, activo: true, unidad: 'UNIDAD',
      precioCompra: 10, precioVenta: 20, ubicacion: null } as Repuesto);
    const servicio = TestBed.inject(DatosService);
    expect((await servicio.buscarRepuestos('corolla toyota')).some(r => r.id === id)).toBeTrue();
    expect((await servicio.buscarRepuestos('toyota yaris')).some(r => r.id === id)).toBeFalse();
    expect((await servicio.buscarRepuestos('toyota', true)).some(r => r.id === id)).toBeFalse();
    expect(api.buscar).not.toHaveBeenCalled();
  });
});
