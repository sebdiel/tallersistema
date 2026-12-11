import { TestBed } from '@angular/core/testing';
import { DatosService } from '../../core/datos.service';
import { OrdenTrabajo, Taller } from '../../core/models';
import { ComprobanteComponent } from './comprobante.component';
import { crearComprobantePdf } from './comprobante-pdf';

const orden = (): OrdenTrabajo => ({
  id: 'orden', numero: 5, estado: 'ENTREGADO', vehiculoId: 'vehiculo', clienteId: 'cliente', mecanicoId: null,
  problemaReportado: 'Cambio de aceite', diagnostico: null, observacionesRecepcion: null,
  kilometrajeIngreso: 1000, sinRepuestos: true, descuento: 0,
  fechaIngreso: '2026-12-03T12:00:00Z', fechaTerminado: null, fechaEntrega: '2026-12-03T14:00:00Z',
  repuestos: [], externos: [], historial: [],
  manoObra: [{ id: 'servicio', servicioId: null, descripcion: 'Cambio de aceite', monto: 125.5, mecanicoId: null }],
  pagos: [], cliente: { nombre: 'Cliente de prueba', telefono: '00000000' } as OrdenTrabajo['cliente'],
});

describe('PDF del comprobante', () => {
  it('genera un archivo PDF real con servicio, importe y aviso de documento interno', async () => {
    const file = crearComprobantePdf(orden(), { nombre: 'Taller de prueba' } as Taller);
    expect(file.type).toBe('application/pdf');
    expect(file.name).toBe('Comprobante-OT-0005.pdf');
    const texto = new TextDecoder('latin1').decode(await file.arrayBuffer());
    expect(texto.startsWith('%PDF-')).toBeTrue();
    expect(texto).toContain('Cambio de aceite');
    expect(texto).toContain('125,50');
    expect(texto).toContain('No v');
  });

  it('pagina automáticamente órdenes extensas y distingue presupuestos', async () => {
    const o = orden(); o.estado = 'EN_DIAGNOSTICO';
    o.manoObra = Array.from({ length: 90 }, (_, i) => ({
      id: String(i), servicioId: null, descripcion: 'Servicio detallado ' + i, monto: 10, mecanicoId: null,
    }));
    const file = crearComprobantePdf(o, null);
    const texto = new TextDecoder('latin1').decode(await file.arrayBuffer());
    expect(file.name).toBe('Presupuesto-OT-0005.pdf');
    expect((texto.match(/\/Type \/Page\b/g) ?? []).length).toBeGreaterThan(1);
    expect(texto).toContain('Servicio detallado 89');
  });
});

describe('Compartir comprobante como archivo', () => {
  let componente: ComprobanteComponent;
  let descargar: jasmine.Spy;
  const descriptores = new Map<string, PropertyDescriptor | undefined>();
  function navegador(nombre: string, value: unknown) {
    Object.defineProperty(navigator, nombre, { configurable: true, value });
  }
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [{ provide: DatosService, useValue: {} }] });
    componente = TestBed.runInInjectionContext(() => new ComprobanteComponent());
    componente.pdf.set(new File(['%PDF-1.3'], 'Comprobante.pdf', { type: 'application/pdf' }));
    descargar = spyOn<any>(componente, 'descargarPdf');
    for (const k of ['share', 'canShare']) descriptores.set(k, Object.getOwnPropertyDescriptor(navigator, k));
  });
  afterEach(() => {
    for (const [k, descriptor] of descriptores) {
      if (descriptor) Object.defineProperty(navigator, k, descriptor);
      else delete (navigator as unknown as Record<string, unknown>)[k];
    }
  });
  it('comparte el PDF como archivo sin enviar un enlace ni elegir destinatario', async () => {
    const compartir = jasmine.createSpy().and.resolveTo();
    navegador('canShare', () => true); navegador('share', compartir);
    await componente.compartirPdf();
    expect(compartir).toHaveBeenCalledWith({ files: [componente.pdf()], title: 'Comprobante.pdf' });
    expect(descargar).not.toHaveBeenCalled();
  });
  it('descarga el PDF si el dispositivo no puede compartir archivos', async () => {
    navegador('canShare', () => false); navegador('share', jasmine.createSpy());
    await componente.compartirPdf();
    expect(descargar).toHaveBeenCalled();
    expect(componente.avisoPdf()).toContain('PDF descargado');
  });
  it('cancelar el menú no descarga ni muestra un error', async () => {
    navegador('canShare', () => true);
    navegador('share', () => Promise.reject(new DOMException('Cancelado', 'AbortError')));
    await componente.compartirPdf();
    expect(descargar).not.toHaveBeenCalled();
    expect(componente.avisoPdf()).toBeNull();
    expect(componente.compartiendo()).toBeFalse();
  });
});
