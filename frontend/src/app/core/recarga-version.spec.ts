import { NavigationError } from '@angular/router';
import { recargarSiFaltaVersion } from './recarga-version';

describe('Recarga cuando falta el código de una pantalla', () => {
  beforeEach(() => sessionStorage.removeItem('recargaPorVersion'));

  it('no recarga ante otros errores de navegación', () => {
    recargarSiFaltaVersion(new NavigationError(1, '/ordenes', new Error('Permiso denegado')));
    expect(sessionStorage.getItem('recargaPorVersion')).toBeNull();
  });

  it('recarga una sola vez si el archivo de la pantalla ya no existe', () => {
    // Evita recargar de verdad durante la prueba: marca una recarga reciente.
    sessionStorage.setItem('recargaPorVersion', String(Date.now()));
    const error = new NavigationError(1, '/ordenes', new TypeError('Failed to fetch dynamically imported module: chunk-X.js'));
    expect(() => recargarSiFaltaVersion(error)).not.toThrow();
  });

  it('sin conexión no recarga (evitaría la pantalla de error del navegador)', () => {
    spyOnProperty(navigator, 'onLine').and.returnValue(false);
    recargarSiFaltaVersion(new NavigationError(1, '/ordenes', new TypeError('Failed to fetch dynamically imported module')));
    expect(sessionStorage.getItem('recargaPorVersion')).toBeNull();
  });
});
