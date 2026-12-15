import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { ServiciosApi, TallerApi } from './api.service';
import { AuthService } from './auth.service';
import { DatosService } from './datos.service';
import { Rol } from './models';
import { EventoInstalacionPwa, PwaService } from './pwa.service';
import { SyncService } from './sync.service';
import { InicioComponent } from '../features/inicio/inicio.component';
import { ConfiguracionComponent } from '../features/configuracion/configuracion.component';

describe('Instalación PWA para el administrador', () => {
  it('captura beforeinstallprompt, lanza el diálogo y marca instalada si acepta', async () => {
    TestBed.configureTestingModule({});
    const servicio = TestBed.inject(PwaService);
    expect(servicio.puedeInstalarDirecto()).toBeFalse();

    const prompt = jasmine.createSpy('prompt').and.resolveTo();
    const evento = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), {
      prompt,
      userChoice: Promise.resolve({ outcome: 'accepted' as const }),
    }) as EventoInstalacionPwa;

    window.dispatchEvent(evento);
    expect(evento.defaultPrevented).toBeTrue();
    expect(servicio.puedeInstalarDirecto()).toBeTrue();

    const res = await servicio.intentarInstalar();
    expect(prompt).toHaveBeenCalledTimes(1);
    expect(res.instalada).toBeTrue();
    expect(servicio.instalada()).toBeTrue();
    expect(servicio.puedeInstalarDirecto()).toBeFalse();
  });

  it('devuelve instrucciones si el navegador no entregó evento nativo', async () => {
    TestBed.configureTestingModule({});
    const servicio = TestBed.inject(PwaService);
    const res = await servicio.intentarInstalar();
    expect(res.instalada).toBeFalse();
    // Las pruebas corren en modo desarrollo: explica por qué no se puede instalar.
    expect(res.mensaje).toContain('modo desarrollo');
  });

  it('fuera de desarrollo y con HTTPS guía por el menú del navegador', () => {
    TestBed.configureTestingModule({});
    const servicio = TestBed.inject(PwaService);
    Object.assign(servicio, { modoDesarrollo: false, conexionSegura: true, esIos: false });
    expect(servicio.guiaInstalacion()).toContain('Instalar aplicación');
    Object.assign(servicio, { conexionSegura: false });
    expect(servicio.guiaInstalacion()).toContain('HTTPS');
    Object.assign(servicio, { conexionSegura: true, esIos: true });
    expect(servicio.guiaInstalacion()).toContain('Agregar a pantalla de inicio');
  });

  it('muestra la descarga de la PWA en Inicio solo al ADMIN', async () => {
    let rol: Rol = 'ADMIN';
    await TestBed.configureTestingModule({
      imports: [InicioComponent],
      providers: [
        provideRouter([]),
        {
          provide: AuthService,
          useValue: {
            usuario: () => ({ id: '1', nombre: 'Ana', email: 'a@taller.bo', rol, taller: null }),
            tieneRol: (...roles: Rol[]) => roles.includes(rol),
          },
        },
        {
          provide: DatosService,
          useValue: {
            resumenOrdenes: async () => ({}),
            agendaEntregas: async () => ({}),
          },
        },
        {
          provide: SyncService,
          useValue: { ultimaSync: signal(0), sincronizando: signal(false), pendientes: signal(0) },
        },
      ],
    }).compileComponents();

    const adminFix = TestBed.createComponent(InicioComponent);
    adminFix.detectChanges();
    expect((adminFix.nativeElement as HTMLElement).textContent).toContain('Instalar');

    rol = 'MECANICO';
    const mecFix = TestBed.createComponent(InicioComponent);
    mecFix.detectChanges();
    expect((mecFix.nativeElement as HTMLElement).textContent).not.toContain('Instalar');
  });

  it('muestra la descarga de la PWA en Configuración a todos los roles', async () => {
    let rol: Rol = 'ADMIN';
    await TestBed.configureTestingModule({
      imports: [ConfiguracionComponent],
      providers: [
        provideRouter([]),
        {
          provide: AuthService,
          useValue: {
            usuario: () => ({ id: '1', nombre: 'Ana', email: 'a@taller.bo', rol, taller: null }),
            tieneRol: (...roles: Rol[]) => roles.includes(rol),
            logout: () => {},
          },
        },
        {
          provide: TallerApi,
          useValue: { obtener: () => of({ id: 't1', nombre: 'Taller', direccion: '', telefono: '' }) },
        },
        {
          provide: ServiciosApi,
          useValue: { listar: () => of([]), frecuentes: () => of([]) },
        },
        {
          provide: SyncService,
          useValue: { limpiarCache: async () => {}, descargarSnapshot: async () => {} },
        },
      ],
    }).compileComponents();

    const adminFix = TestBed.createComponent(ConfiguracionComponent);
    adminFix.detectChanges();
    expect((adminFix.nativeElement as HTMLElement).textContent).toContain('Instalar');

    for (const otro of ['MECANICO', 'SUPERADMIN'] as Rol[]) {
      rol = otro;
      const fix = TestBed.createComponent(ConfiguracionComponent);
      fix.detectChanges();
      const texto = (fix.nativeElement as HTMLElement).textContent;
      expect(texto).withContext(otro).toContain('Instalar');
      expect(texto).withContext(otro).not.toContain('Datos del taller');
    }
  });
});
