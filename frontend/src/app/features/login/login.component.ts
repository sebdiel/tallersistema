import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { mensajeError } from '../../core/auth.interceptor';
import { AuthService } from '../../core/auth.service';

/** HU-01: inicio de sesión. */
@Component({
  selector: 'app-login',
  standalone: true,
  imports: [ReactiveFormsModule],
  template: `
    <div class="fondo">
      <div class="mensaje">
        <h2>Todo su taller <span>en un solo lugar</span></h2>
        <p>Órdenes de trabajo, clientes e inventario, incluso sin conexión.</p>
      </div>

      <form class="caja" [formGroup]="form" (ngSubmit)="ingresar()">
        <div class="cabecera">
          <h1 class="marca-logo"><img class="logo-claro" src="logo-motoraapp.png" alt="MotoraApp – Gestión de talleres" /><img class="logo-oscuro" src="logo-motoraapp-oscuro.png" alt="MotoraApp – Gestión de talleres" /></h1>
        </div>

        @if (error()) {
          <div class="alerta alerta-error">{{ error() }}</div>
        } @else if (auth.motivoSalida()) {
          <div class="alerta alerta-warn">{{ auth.motivoSalida() }}</div>
        }

        <div class="campo">
          <label for="email">Correo electrónico</label>
          <input id="email" type="email" formControlName="email" autocomplete="username" />
        </div>

        <div class="campo">
          <label for="password">Contraseña</label>
          <input
            id="password"
            type="password"
            formControlName="password"
            autocomplete="current-password"
          />
        </div>

        <button class="btn btn-bloque" type="submit" [disabled]="form.invalid || cargando()">
          {{ cargando() ? 'Ingresando…' : 'Ingresar' }}
        </button>

        <p class="contacto">
          ¿Quiere registrar su taller?
          <a [href]="enlaceContacto" target="_blank" rel="noopener">Contáctenos</a>
        </p>
      </form>
    </div>
  `,
  styles: `
    /* Tema claro: fondo blanco. */
    .fondo {
      --login-fondo: #fff;
      --login-titulo: #0f2a43; /* azul del logo */
      --login-dorado: #e09a00; /* dorado del logo */
      --login-campo: #fff;
      --login-borde: #c9c9c4;
      --texto-suave: #5c5c5c;
      min-height: 100vh;
      min-height: 100dvh;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      padding: 20px 16px;
      background: var(--login-fondo);
    }
    /* Tema oscuro: fondo negro. */
    :host-context([data-tema='industrial']) .fondo {
      --login-fondo: #0d0d0d;
      --login-titulo: #fff;
      --login-dorado: #e09a00;
      --login-campo: #191919;
      --login-borde: #555;
      --texto-suave: #c4c4c4;
      --primario: #d4a537;
      --primario-claro: #e3b84d;
    }
    .caja {
      width: 100%;
      max-width: 380px;
      display: flex;
      flex-direction: column;
      gap: 14px;
      padding: 0 8px;
    }
    .marca-logo {
      margin: 0 0 8px;
    }
    .marca-logo img {
      max-width: 270px;
      margin: 0 auto;
    }
    .caja .campo input {
      background: var(--login-campo);
      border-color: var(--login-borde);
    }
    /* Chrome pinta de celeste los datos guardados: se tapa con el color del campo. */
    .caja input:-webkit-autofill,
    .caja input:-webkit-autofill:focus {
      -webkit-text-fill-color: var(--texto);
      caret-color: var(--texto);
      box-shadow: 0 0 0 100px var(--login-campo) inset;
    }
    .mensaje {
      margin-bottom: 16px;
      text-align: center;
    }
    .mensaje h2 {
      margin: 0;
      color: var(--login-titulo);
      font-family: 'Exo 2', 'Space Grotesk', sans-serif; /* la misma letra del logo */
      font-style: italic;
      font-size: min(6.3vw, 1rem + 1.9vw, 2.4rem); /* siempre en una línea */
      white-space: nowrap;
      font-weight: 800;
      letter-spacing: -0.03em;
      word-spacing: 0.04em;
      line-height: 1.15;
    }
    .mensaje h2 span {
      color: var(--login-dorado);
    }
    /* Línea fina dorada que se desvanece en los extremos. */
    .mensaje h2::after {
      content: '';
      display: block;
      width: 120px;
      height: 1px;
      margin: 12px auto 10px;
      background: linear-gradient(90deg, transparent, var(--login-dorado), transparent);
    }
    .mensaje p {
      margin: 0;
      color: var(--texto-suave);
      font-size: clamp(0.85rem, 0.8rem + 0.2vw, 0.98rem);
      line-height: 1.5;
      text-wrap: balance;
    }
    .contacto {
      margin: 0;
      text-align: center;
      color: var(--texto-suave);
      font-size: 0.9rem;
    }
    .contacto a {
      display: inline-block;
      padding: 8px 2px;
      font-weight: 600;
    }
  `,
})
export class LoginComponent {
  readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  /** El alta de talleres la hace el SuperAdmin (HU-25); aquí solo se pide por WhatsApp. */
  readonly enlaceContacto = `https://wa.me/59175990704?text=${encodeURIComponent(
    'Hola, quiero registrar mi taller en MotoraApp.',
  )}`;

  readonly cargando = signal(false);
  readonly error = signal<string | null>(null);

  readonly form = inject(FormBuilder).nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required, Validators.minLength(6)]],
  });

  ingresar() {
    if (this.form.invalid) return;
    this.cargando.set(true);
    this.error.set(null);
    const { email, password } = this.form.getRawValue();

    this.auth.login(email, password).subscribe({
      next: () => this.router.navigate(['/']),
      error: (err) => {
        this.error.set(mensajeError(err));
        this.cargando.set(false);
      },
    });
  }
}
