import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { signal } from '@angular/core';
import { ConexionService } from '../../core/conexion.service';
import { DatosService } from '../../core/datos.service';
import { OrdenTrabajo, Vehiculo } from '../../core/models';
import { OrdenNuevaComponent } from './orden-nueva.component';

describe('Pantalla de recepción', () => {
  let fixture: ComponentFixture<OrdenNuevaComponent>;
  let datos: jasmine.SpyObj<DatosService>;
  const html = () => fixture.nativeElement as HTMLElement;
  const boton = (texto: string) => Array.from(html().querySelectorAll('button'))
    .find(b => b.textContent?.trim() === texto)!;
  async function render() { fixture.detectChanges(); await fixture.whenStable(); fixture.detectChanges(); }
  async function escribir(selector: string, valor: string) {
    const e = html().querySelector<HTMLInputElement>(selector)!;
    e.value = valor; e.dispatchEvent(new Event('input')); await render();
  }

  beforeEach(async () => {
    datos = jasmine.createSpyObj('DatosService', ['agendaEntregas', 'buscarVehiculos', 'buscarClientes', 'crearOrden']);
    datos.agendaEntregas.and.resolveTo({}); datos.buscarVehiculos.and.resolveTo([]); datos.buscarClientes.and.resolveTo([]);
    await TestBed.configureTestingModule({ imports: [OrdenNuevaComponent], providers: [provideRouter([]),
      { provide: DatosService, useValue: datos },
      { provide: ConexionService, useValue: { enLinea: signal(true) } },
    ] }).compileComponents();
    fixture = TestBed.createComponent(OrdenNuevaComponent); await render();
  });

  it('abre vehículo nuevo y muestra la validación sin cerrar la ventana', async () => {
    await fixture.componentInstance.cambiarANuevo(); await render();
    expect(html().querySelector('[role="dialog"]')).not.toBeNull();
    boton('Listo').click(); await render();
    expect(html().textContent).toContain('Complete placa, marca y modelo');
    expect(html().querySelector('[role="dialog"]')).not.toBeNull();
    expect(datos.crearOrden).not.toHaveBeenCalled();
  });

  it('si no encuentra el vehículo ofrece registrarlo', async () => {
    html().querySelector<HTMLButtonElement>('.flecha')!.click(); await render();
    expect(html().querySelector('.enlace-nuevo')?.getAttribute('href')).toBe('/vehiculos/nuevo');
  });

  it('elige el propietario en la lista propia de la aplicación', async () => {
    datos.buscarClientes.and.resolveTo([{ id: 'c1', nombre: 'Ana', telefono: '70000000', ciNit: null, email: null, direccion: null, activo: true }]);
    await fixture.componentInstance.cambiarANuevo(); await render();
    html().querySelector<HTMLButtonElement>('#propietario')!.click(); await render();
    html().querySelector<HTMLButtonElement>('[data-valor="c1"]')!.click(); await render();
    expect(fixture.componentInstance.clienteId.value).toBe('c1');
    expect(html().textContent).toContain('Propietario seleccionado');
  });

  it('valida teléfono del cliente y conserva los datos al corregirlo', async () => {
    await fixture.componentInstance.cambiarANuevo(); await render();
    await escribir('#placa', '1234ABC'); await escribir('#marca', 'Toyota'); await escribir('#modelo', 'Corolla');
    boton('Cliente nuevo').click(); await render();
    await escribir('#cnombre', 'Cliente de prueba'); await escribir('#ctel', 'abc');
    boton('Listo').click(); await render();
    expect(html().textContent).toContain('Complete nombre y teléfono del cliente');
    await escribir('#ctel', '70000000');
    boton('Listo').click(); await render();
    expect(html().querySelector('[role="dialog"]')).toBeNull();
    expect(html().querySelector('.resumen-nuevo')?.textContent).toContain('1234ABC');
    expect(html().querySelector('.resumen-nuevo')?.textContent).toContain('Cliente de prueba');
  });

  it('muestra los vehículos solo al tocar el buscador o al escribir', async () => {
    const corolla = { id: 'v1', placa: '1001TST', marca: 'Toyota', modelo: 'Corolla', cliente: { nombre: 'Ana' } } as Vehiculo;
    datos.buscarVehiculos.and.resolveTo([corolla]);
    fixture.componentInstance.vehiculos.set([corolla]); await render();
    const input = html().querySelector<HTMLInputElement>('input.buscador')!;
    expect(html().textContent).not.toContain('1001TST');
    input.dispatchEvent(new Event('focus')); await render();
    expect(html().textContent).toContain('1001TST');
    input.dispatchEvent(new Event('blur')); await render();
    expect(html().textContent).not.toContain('1001TST');
    await escribir('input.buscador', '1001');
    expect(datos.buscarVehiculos).toHaveBeenCalledWith('1001');
    expect(html().textContent).toContain('1001TST');
  });

  it('al cancelar el alta inicial vuelve a buscar vehículos registrados', async () => {
    await fixture.componentInstance.cambiarANuevo(); await render();
    boton('Cancelar').click(); await render();
    expect(fixture.componentInstance.modo()).toBe('existente');
    expect(html().querySelector('[role="dialog"]')).toBeNull();
  });

  it('impide guardar sin motivo o con costo estimado negativo', async () => {
    fixture.componentInstance.form.controls.tipoAtencion.setValue('REVISION');
    fixture.componentInstance.vehiculo.set({ id: 'vehiculo', kilometraje: 1000 } as Vehiculo); await render();
    await fixture.componentInstance.guardar(); await render();
    expect(datos.crearOrden).not.toHaveBeenCalled();
    await escribir('#problema', 'Cambio de aceite'); await escribir('#costo', '-10');
    await fixture.componentInstance.guardar(); await render();
    expect(datos.crearOrden).not.toHaveBeenCalled();
    expect(html().textContent).toContain('Revise');
  });

  it('empieza sin tipo de atención y no permite guardar hasta elegirlo', async () => {
    const c = fixture.componentInstance;
    c.vehiculo.set({ id: 'vehiculo', kilometraje: 1000 } as Vehiculo);
    c.form.patchValue({ problemaReportado: 'Cambio de aceite', kilometrajeIngreso: 1000 });
    expect(c.form.controls.tipoAtencion.value).toBe('');
    await c.guardar(); await render();
    expect(datos.crearOrden).not.toHaveBeenCalled();
    expect(html().textContent).toContain('Seleccione el tipo de atención');
    c.form.controls.tipoAtencion.setValue('DIRECTO');
    expect(c.form.valid).toBeTrue();
  });

  it('pide confirmar un día ocupado antes de asignar la entrega', async () => {
    const componente = fixture.componentInstance;
    componente.agenda.set({ [componente.hoy]: [{ id: 'otra', vehiculo: { placa: '2345XYZ' } } as OrdenTrabajo] });
    await render(); (html().querySelector('.dia') as HTMLButtonElement).click(); await render();
    expect(componente.entrega()).toBeNull();
    expect(html().textContent).toContain('2345XYZ');
    boton('Sí, acepto esa fecha').click(); await render();
    expect(componente.entrega()).toBe(componente.hoy);
    expect(html().querySelector('[role="alertdialog"]')).toBeNull();
  });
});
