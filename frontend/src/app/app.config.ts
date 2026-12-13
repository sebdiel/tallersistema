import { registerLocaleData } from '@angular/common';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import localeEsBo from '@angular/common/locales/es-BO';
import {
  ApplicationConfig,
  LOCALE_ID,
  isDevMode,
  provideZoneChangeDetection,
} from '@angular/core';
import {
  PreloadAllModules,
  provideRouter,
  withComponentInputBinding,
  withNavigationErrorHandler,
  withPreloading,
} from '@angular/router';
import { provideServiceWorker } from '@angular/service-worker';
import { routes } from './app.routes';
import { authInterceptor } from './core/auth.interceptor';
import { recargarSiFaltaVersion } from './core/recarga-version';

// Números y fechas en formato boliviano (1.234,50 · sáb 18/10).
registerLocaleData(localeEsBo);

export const appConfig: ApplicationConfig = {
  providers: [
    provideZoneChangeDetection({ eventCoalescing: true }),
    provideRouter(
      routes,
      withComponentInputBinding(),
      // Con conexión, descarga en segundo plano el código de todas las pantallas:
      // si luego se corta internet, Órdenes, Vehículos e Inventario siguen abriendo.
      withPreloading(PreloadAllModules),
      // Si falta el código de una pantalla (versión vieja en caché), recarga la app.
      withNavigationErrorHandler(recargarSiFaltaVersion),
    ),
    provideHttpClient(withInterceptors([authInterceptor])),
    { provide: LOCALE_ID, useValue: 'es-BO' },
    provideServiceWorker('ngsw-worker.js', {
      enabled: !isDevMode(),
      registrationStrategy: 'registerWhenStable:30000',
    }),
  ],
};
