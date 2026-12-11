import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AuthService } from '../../core/auth.service';
import { DatosService } from '../../core/datos.service';
import { Repuesto } from '../../core/models';
import { InventarioListaComponent } from './inventario-lista.component';

describe('Inventario por vehículo compatible', () => {
  let fixture: ComponentFixture<InventarioListaComponent>;
  const pieza = (id: string, marcaVehiculo?: string, modeloVehiculo?: string) => ({
    id, codigo: id, nombre: 'Filtro ' + id, marca: 'Bosch', marcaVehiculo, modeloVehiculo,
    activo: true, stock: 2, stockMinimo: 1, precioVenta: 30, unidad: 'UNIDAD', ubicacion: null,
  } as Repuesto);

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [InventarioListaComponent], providers: [
      provideRouter([]), { provide: AuthService, useValue: { tieneRol: () => true } },
      { provide: DatosService, useValue: { buscarRepuestos: async () => [
        pieza('a', 'Toyota', 'Corolla'), pieza('b', 'TOYOTA', 'Yaris'), pieza('c', 'Nissan', 'March'), pieza('d'),
      ] } },
    ] }).compileComponents();
    fixture = TestBed.createComponent(InventarioListaComponent);
    fixture.detectChanges(); await fixture.whenStable(); fixture.detectChanges();
  });

  it('combina marca y modelo, agrupa marcas sin distinguir mayúsculas y conserva los antiguos', () => {
    const c = fixture.componentInstance;
    expect(c.visibles().length).toBe(4);
    expect(c.marcas().length).toBe(2);
    c.elegirMarca('Toyota');
    expect(c.visibles().map(r => r.id)).toEqual(['a', 'b']);
    expect(c.modelos()).toEqual(['Corolla', 'Yaris']);
    c.modeloElegido.set('Corolla');
    expect(c.visibles().map(r => r.id)).toEqual(['a']);
    c.elegirMarca('Nissan');
    expect(c.modeloElegido()).toBe('');
    expect(c.visibles().map(r => r.id)).toEqual(['c']);
    c.elegirMarca('');
    expect(c.visibles().length).toBe(4);
  });

  it('muestra el fabricante del repuesto separado del vehículo compatible', () => {
    const texto = (fixture.nativeElement as HTMLElement).textContent!;
    expect(texto).toContain('Bosch');
    expect(texto).toContain('Vehículo: Toyota Corolla');
  });
});
