import { Injectable, computed, signal } from '@angular/core';

/** Evento emitido por navegadores Chromium cuando la PWA puede instalarse directamente. */
export interface EventoInstalacionPwa extends Event {
  prompt(): Promise<void>;
  readonly userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

/**
 * Gestiona la detección e instalación de la PWA en el dispositivo.
 * Se inicializa desde el componente raíz para capturar `beforeinstallprompt`.
 */
@Injectable({ providedIn: 'root' })
export class PwaService {
  private readonly evento = signal<EventoInstalacionPwa | null>(null);

  readonly instalada = signal(this.detectarInstalada());
  readonly instalando = signal(false);
  readonly esIos =
    typeof navigator !== 'undefined' &&
    /iPad|iPhone|iPod/.test(navigator.userAgent) &&
    !(window as { MSStream?: unknown }).MSStream;

  readonly puedeInstalarDirecto = computed(() => !this.instalada() && this.evento() !== null);

  constructor() {
    if (typeof window === 'undefined') return;

    window.addEventListener('beforeinstallprompt', (ev) => {
      ev.preventDefault();
      this.evento.set(ev as EventoInstalacionPwa);
    });

    window.addEventListener('appinstalled', () => {
      this.evento.set(null);
      this.instalada.set(true);
    });

    const media = window.matchMedia?.('(display-mode: standalone)');
    media?.addEventListener?.('change', (ev) => {
      if (ev.matches) {
        this.evento.set(null);
        this.instalada.set(true);
      }
    });
  }

  /** Devuelve instrucciones manuales según el dispositivo cuando no hay diálogo nativo. */
  guiaInstalacion(): string {
    if (this.esIos) {
      return 'En Safari toca Compartir y luego «Agregar a pantalla de inicio».';
    }
    return 'En el menú del navegador (⋮) elige «Instalar aplicación» o «Instalar MotoraApp». En desarrollo local la instalación directa se activa en producción con HTTPS.';
  }

  /**
   * Lanza el diálogo nativo de instalación si está disponible o devuelve
   * instrucciones manuales para instalar la PWA.
   */
  async intentarInstalar(): Promise<{ instalada: boolean; mensaje: string }> {
    if (this.instalada()) {
      return { instalada: true, mensaje: 'MotoraApp ya está instalada en este dispositivo.' };
    }
    const ev = this.evento();
    if (!ev) {
      return { instalada: false, mensaje: this.guiaInstalacion() };
    }

    this.instalando.set(true);
    try {
      await ev.prompt();
      const { outcome } = await ev.userChoice;
      this.evento.set(null);
      if (outcome === 'accepted') {
        this.instalada.set(true);
        return { instalada: true, mensaje: 'MotoraApp se instaló correctamente en este dispositivo.' };
      }
      return { instalada: false, mensaje: 'Instalación cancelada. Puedes volver a intentarlo cuando quieras.' };
    } finally {
      this.instalando.set(false);
    }
  }

  private detectarInstalada(): boolean {
    if (typeof window === 'undefined') return false;
    return (
      window.matchMedia?.('(display-mode: standalone)').matches === true ||
      (navigator as { standalone?: boolean }).standalone === true
    );
  }
}
