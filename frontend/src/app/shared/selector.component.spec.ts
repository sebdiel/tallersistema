import { TestBed } from '@angular/core/testing';
import { SelectorComponent } from './selector.component';

describe('Selector de opciones', () => {
  const crear = () => {
    const f = TestBed.createComponent(SelectorComponent);
    f.componentRef.setInput('idCampo', 'x');
    f.componentRef.setInput('etiqueta', 'Categoría');
    f.componentRef.setInput('opciones', [{ valor: '', texto: 'Todas' }, { valor: 'FRENOS', texto: 'Frenos' }]);
    f.detectChanges();
    const el = f.nativeElement as HTMLElement;
    return { f, el, boton: el.querySelector<HTMLButtonElement>('#x')!, panel: el.querySelector('dialog')! };
  };

  it('abre la lista, avisa la opción elegida y se cierra', () => {
    const { f, el, boton, panel } = crear();
    const elegidos: string[] = [];
    f.componentInstance.elegido.subscribe((v) => elegidos.push(v));
    expect(boton.textContent).toContain('Todas');
    boton.click();
    expect(panel.open).toBeTrue();
    el.querySelectorAll<HTMLButtonElement>('.opcion')[1].click();
    expect(elegidos).toEqual(['FRENOS']);
    expect(panel.open).toBeFalse();
  });

  it('al tocar fuera se cierra sin cambiar nada', () => {
    const { f, boton, panel } = crear();
    const elegido = jasmine.createSpy();
    f.componentInstance.elegido.subscribe(elegido);
    boton.click();
    panel.click();
    expect(panel.open).toBeFalse();
    expect(elegido).not.toHaveBeenCalled();
  });
});
