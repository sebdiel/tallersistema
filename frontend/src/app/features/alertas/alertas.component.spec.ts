import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AlertasService } from '../../core/alertas.service';
import { AuthService } from '../../core/auth.service';
import { ConexionService } from '../../core/conexion.service';
import { DatosService } from '../../core/datos.service';
import { Alerta, OrdenTrabajo } from '../../core/models';
import { AlertasComponent } from './alertas.component';

describe('Notificaciones con acciones', () => {
  const aviso = (tipo: Alerta['tipo'], id: string = tipo): Alerta =>
    ({ id, tipo, mensaje: `Aviso ${tipo}`, referenciaId: 'ref-' + id, createdAt: '' });
  let datos: jasmine.SpyObj<DatosService>;

  async function crear(lista: Alerta[], rol = 'ADMIN') {
    datos = jasmine.createSpyObj('DatosService', ['obtenerOrden']);
    await TestBed.configureTestingModule({
      imports: [AlertasComponent],
      providers: [
        provideRouter([]),
        { provide: AlertasService, useValue: { alertas: signal(lista), cargar: () => {}, resolver: jasmine.createSpy() } },
        { provide: ConexionService, useValue: { enLinea: signal(true) } },
        { provide: DatosService, useValue: datos },
        { provide: AuthService, useValue: { tieneRol: (...r: string[]) => r.includes(rol), usuario: () => ({ taller: { nombre: 'Taller' } }) } },
      ],
    }).compileComponents();
    const f = TestBed.createComponent(AlertasComponent);
    f.detectChanges();
    return f;
  }
  const textos = (el: HTMLElement) => Array.from(el.querySelectorAll('.acciones-aviso .btn')).map((b) => b.textContent!.trim());

  it('muestra la acción que corresponde a cada aviso', async () => {
    const f = await crear([
      aviso('ORDEN_TERMINADA'), aviso('STOCK_BAJO'), aviso('ENTREGA_ATRASADA'),
      aviso('ORDEN_ESTANCADA'), aviso('COBRO_PENDIENTE'), aviso('ENTREGA_MANANA'),
    ]);
    // Ordenados por urgencia: rojo (atrasada), amarillo (stock bajo, estancada, cobro, mañana), verde (listo).
    expect(textos(f.nativeElement)).toEqual([
      'Cambiar fecha', 'Abrir orden', 'Registrar entrada', 'Abrir orden', 'Cobrar', 'Ver calendario', 'WhatsApp', 'Ya avisé',
    ]);
    const cobrar = Array.from((f.nativeElement as HTMLElement).querySelectorAll('a')).find((a) => a.textContent?.trim() === 'Cobrar')!;
    expect(cobrar.getAttribute('href')).toBe('/ordenes/ref-COBRO_PENDIENTE#pagos');
  });

  it('el mecánico no ve "Registrar entrada"', async () => {
    const f = await crear([aviso('STOCK_BAJO')], 'MECANICO');
    expect(textos(f.nativeElement)).toEqual([]);
  });

  it('avisa si el cliente no tiene un teléfono válido para WhatsApp', async () => {
    const f = await crear([aviso('ORDEN_TERMINADA')]);
    datos.obtenerOrden.and.resolveTo({ numero: 1, cliente: { nombre: 'Ana', telefono: 'abc' } } as unknown as OrdenTrabajo);
    spyOn(window, 'open').and.returnValue({ close: () => {}, location: {} } as unknown as Window);
    await f.componentInstance.avisarWhatsApp(aviso('ORDEN_TERMINADA'));
    f.detectChanges();
    expect((f.nativeElement as HTMLElement).textContent).toContain('no tiene un teléfono válido');
  });

  it('colorea por urgencia y agrupa los avisos repetidos', async () => {
    const f = await crear([
      aviso('ORDEN_ESTANCADA', 'e1'), aviso('ORDEN_ESTANCADA', 'e2'), aviso('ORDEN_ESTANCADA', 'e3'),
      aviso('ENTREGA_ATRASADA', 'a1'),
      { ...aviso('STOCK_BAJO', 's1'), mensaje: 'Sin stock: "Filtro"' },
    ]);
    const el = f.nativeElement as HTMLElement;
    expect(el.querySelector('.chip.urgente')?.textContent).toContain('2 urgente');
    expect(el.querySelector('.chip.revisar')?.textContent).toContain('3 por revisar');
    const grupo = el.querySelector('details summary')!;
    expect(grupo.textContent).toContain('3 vehículos estancados');
    expect(grupo.classList).toContain('revisar');
    expect(el.querySelectorAll('details .sublista > li').length).toBe(3);
    // Lo urgente aparece primero.
    expect(el.querySelector('.lista > li')!.classList).toContain('urgente');
  });
});
