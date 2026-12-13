import { NavigationError } from '@angular/router';

/** Errores del navegador cuando falta un archivo de código de una versión anterior. */
const ARCHIVO_FALTANTE =
  /Failed to fetch dynamically imported module|error loading dynamically imported module|Importing a module script failed|Loading chunk [\w-]+ failed|ChunkLoadError/i;

const CLAVE = 'recargaPorVersion';

/**
 * Tras una actualización, una pestaña abierta puede pedir pantallas (Órdenes,
 * Vehículos…) cuyo código ya no existe: el botón "no hace nada". En ese caso
 * se recarga la app en la pantalla pedida para traer la versión nueva.
 * Solo una vez cada 10 s, para no entrar en un ciclo si el servidor no responde.
 */
export function recargarSiFaltaVersion(e: NavigationError): void {
  const mensaje = String((e.error as Error | undefined)?.message ?? e.error ?? '');
  if (!ARCHIVO_FALTANTE.test(mensaje)) return;
  // Sin conexión no hay versión nueva que traer: recargar solo mostraría el error del navegador.
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
  try {
    const ultima = Number(sessionStorage.getItem(CLAVE) ?? 0);
    if (Date.now() - ultima < 10_000) return;
    sessionStorage.setItem(CLAVE, String(Date.now()));
  } catch {
    // Sin sessionStorage: se recarga igual.
  }
  window.location.assign(e.url);
}
