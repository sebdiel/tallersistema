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
    f.componentInstance.elegido.subscribe((v) => elegidos.push(String(v)));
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

  it('como campo de formulario carga, guarda el número y se deshabilita', () => {
    const f = TestBed.createComponent(SelectorComponent<number>);
    f.componentRef.setInput('idCampo', 'm');
    f.componentRef.setInput('etiqueta', 'Meses');
    f.componentRef.setInput('opciones', [{ valor: 1, texto: '1 mes' }, { valor: 3, texto: '3 meses' }]);
    const guardado = jasmine.createSpy();
    f.componentInstance.registerOnChange(guardado);
    f.componentInstance.writeValue(3);
    f.detectChanges();
    const el = f.nativeElement as HTMLElement;
    expect(el.querySelector('#m')!.textContent).toContain('3 meses');
    expect(guardado).not.toHaveBeenCalled();
    el.querySelector<HTMLButtonElement>('#m')!.click();
    el.querySelectorAll<HTMLButtonElement>('.opcion')[0].click();
    expect(guardado).toHaveBeenCalledOnceWith(1);
    f.componentInstance.setDisabledState(true);
    f.detectChanges();
    expect(el.querySelector<HTMLButtonElement>('#m')!.disabled).toBeTrue();
  });

  it('busca sin distinguir tildes, no elige deshabilitadas y Enter no envía el formulario', () => {
    const { f, el, boton } = crear();
    f.componentRef.setInput('buscar', 'local');
    f.componentRef.setInput('opciones', [
      { valor: 'a', texto: 'Suspensión', detalle: 'Toyota' },
      { valor: 'b', texto: 'Filtro', deshabilitada: true },
    ]);
    f.detectChanges();
    boton.click();
    expect(el.querySelector<HTMLButtonElement>('[data-valor="b"]')!.disabled).toBeTrue();
    const filtro = el.querySelector<HTMLInputElement>('.filtro')!;
    filtro.value = 'toyota suspension';
    filtro.dispatchEvent(new Event('input'));
    f.detectChanges();
    expect(Array.from(el.querySelectorAll<HTMLElement>('.opcion')).map((o) => o.dataset['valor'])).toEqual(['a']);
    const enter = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
    filtro.dispatchEvent(enter);
    expect(enter.defaultPrevented).toBeTrue();
  });
});
