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
    <!-- El login es siempre oscuro, sea cual sea el tema elegido. -->
    <div class="fondo" data-tema="industrial">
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
    .fondo {
      --primario: #d4a537;
      --primario-claro: #e3b84d;
      --texto: #ececec;
      --texto-suave: #c4c4c4;
      --borde: #4a4a4a;
      --peligro: #ff8a80;
      color-scheme: dark;
      color: var(--texto);
      min-height: 100vh;
      min-height: 100dvh;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 24px;
      padding: 20px 16px;
      background: #0d0d0d;
    }
    .mensaje {
      text-align: center;
    }
    .mensaje h2 {
      margin: 0;
      color: #fff;
      font-size: clamp(1.45rem, 1rem + 1.9vw, 2.4rem);
      font-weight: 300;
      letter-spacing: -0.02em;
      line-height: 1.15;
      text-wrap: balance;
    }
    .mensaje h2 span {
      color: var(--primario-claro);
    }
    /* Línea fina dorada que se desvanece en los extremos. */
    .mensaje h2::after {
      content: '';
      display: block;
      width: 120px;
      height: 1px;
      margin: 14px auto 12px;
      background: linear-gradient(90deg, transparent, var(--primario), transparent);
    }
    .mensaje p {
      margin: 0;
      color: #b0b0b0;
      font-size: clamp(0.85rem, 0.8rem + 0.2vw, 0.98rem);
      line-height: 1.5;
      letter-spacing: 0.01em;
      text-wrap: balance;
    }
    .caja {
      width: 100%;
      max-width: 380px;
      display: flex;
      flex-direction: column;
      gap: 14px;
      padding: 0 8px;
    }
    .marca-logo img {
      margin: 0 auto;
    }
    .caja .campo input {
      background: #191919;
      border-color: #555;
    }
    /* Chrome pinta de celeste los datos guardados: se tapa con el color del campo. */
    .caja input:-webkit-autofill,
    .caja input:-webkit-autofill:focus {
      -webkit-text-fill-color: var(--texto);
      caret-color: var(--texto);
      box-shadow: 0 0 0 100px #191919 inset;
    }
    .cabecera {
      text-align: center;
    }
    .logo {
      font-size: 2.5rem;
    }
    .cabecera p {
      margin: 4px 0 0;
      color: var(--texto-suave);
      font-size: 0.9rem;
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
