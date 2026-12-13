import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AuthService } from '../../core/auth.service';
import { DatosService } from '../../core/datos.service';
import { EstadoOrden, OrdenTrabajo } from '../../core/models';
import { SyncService } from '../../core/sync.service';
import { OrdenesListaComponent } from './ordenes-lista.component';

describe('Órdenes: "Mis órdenes"', () => {
  const orden = (id: string, estado: EstadoOrden, mecanicoId: string | null) =>
    ({ id, numero: 1, estado, mecanicoId, vehiculo: { marca: 'Toyota', modelo: 'Corolla', placa: id }, cliente: { nombre: 'Ana' },
       problemaReportado: 'Ruido', fechaIngreso: '2026-12-01T10:00:00Z' }) as unknown as OrdenTrabajo;
  const lista = [orden('A1', 'RECIBIDO', 'yo'), orden('B2', 'EN_DIAGNOSTICO', 'otro'), orden('C3', 'EN_REPARACION', 'yo')];

  async function crear(rol: string) {
    const datos = jasmine.createSpyObj('DatosService', ['listarOrdenes', 'resumenOrdenes']);
    datos.listarOrdenes.and.resolveTo(lista);
    datos.resumenOrdenes.and.resolveTo({});
    await TestBed.configureTestingModule({
      imports: [OrdenesListaComponent],
      providers: [
        provideRouter([]),
        { provide: DatosService, useValue: datos },
        { provide: SyncService, useValue: { ultimaSync: signal(0), pendientes: signal(0) } },
        { provide: AuthService, useValue: { usuario: () => ({ id: 'yo', rol }) } },
      ],
    }).compileComponents();
    const f = TestBed.createComponent(OrdenesListaComponent);
    f.detectChanges();
    await f.whenStable();
    f.detectChanges();
    return f;
  }

  it('el mecánico entra viendo solo sus órdenes', async () => {
    const f = await crear('MECANICO');
    expect(f.componentInstance.soloMias()).toBeTrue();
    expect(f.componentInstance.ordenes().map((o) => o.id)).toEqual(['A1', 'C3']);
  });

  it('el administrador ve todas y puede filtrar las suyas', async () => {
    const f = await crear('ADMIN');
    expect(f.componentInstance.ordenes().length).toBe(3);
    f.componentInstance.soloMias.set(true);
    f.detectChanges();
    await f.whenStable();
    expect(f.componentInstance.ordenes().map((o) => o.id)).toEqual(['A1', 'C3']);
  });
});
