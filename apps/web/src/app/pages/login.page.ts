import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { loginSchema } from '@scout-base/shared';
import { ApiError } from '../core/api';
import { AuthService } from '../core/auth.service';
import { ButtonComponent } from '../shared/ui/button';
import { InputComponent } from '../shared/ui/form-controls';
import { IconComponent, Icons } from '../shared/ui/icon';
import { TopographicBgComponent } from '../shared/ui/topographic-bg';

const TEST_ACCOUNTS = [
  { label: 'Admin', mail: 'admin@scoutbase.ba', pass: 'ScoutAdmin2026!' },
  { label: 'Starješina', mail: 'starjesina@scoutbase.ba', pass: 'Scout2026!' },
  { label: 'Vođa (Vidre)', mail: 'vidre@scoutbase.ba', pass: 'Scout2026!' },
  { label: 'Samo čitanje', mail: 'pregled@scoutbase.ba', pass: 'Scout2026!' },
];

@Component({
  selector: 'app-login-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, ButtonComponent, InputComponent, IconComponent, TopographicBgComponent],
  template: `
    <div class="relative flex min-h-screen items-center justify-center overflow-hidden bg-paper px-4 py-10">
      <app-topo-bg class="absolute inset-0 h-full w-full text-forest" />

      <div class="relative z-10 w-full max-w-md overflow-hidden rounded-journal border border-border bg-surface shadow-sm">
        <div class="relative overflow-hidden bg-forest px-6 py-7 text-[#F4EFE4]">
          <app-topo-bg class="absolute inset-0 h-full w-full text-[#F4EFE4]" />
          <div class="relative z-10 flex items-center gap-3.5">
            <div class="flex h-12 w-12 items-center justify-center rounded-journal border border-[#F4EFE4]/25 bg-[#162C1F]">
              <app-icon [img]="icons.Compass" class="h-6 w-6 text-[#E0794E]" />
            </div>
            <div>
              <p class="font-mono text-[10px] uppercase tracking-[0.2em] text-[#E59776]">Evidencija izviđačkog odreda</p>
              <h1 class="font-display text-2xl font-bold">Scout Base</h1>
            </div>
          </div>
        </div>

        <form (ngSubmit)="submit()" class="space-y-4 p-6">
          @if (formError()) {
            <div role="alert" class="rounded-journal border border-danger/40 bg-[var(--color-danger-bg)] px-3.5 py-2.5 text-sm text-danger">
              {{ formError() }}
            </div>
          }

          <app-input
            label="Email adresa"
            name="email"
            type="email"
            required
            [(ngModel)]="email"
            [error]="fieldErrors()['email']"
            placeholder="admin@scoutbase.ba"
            autocomplete="email"
          />

          <app-input
            label="Lozinka"
            name="password"
            type="password"
            required
            [(ngModel)]="password"
            [error]="fieldErrors()['password']"
            autocomplete="current-password"
          />

          <button appButton type="submit" variant="accent" size="lg" [loading]="submitting()" class="w-full">
            <app-icon [img]="icons.Lock" class="h-4 w-4" />
            Prijavi se u terenski dnevnik
          </button>

          <div class="rounded-journal border border-dashed border-border bg-paper p-3 text-xs text-ink-muted">
            <p class="mb-1.5 flex items-center gap-1.5 font-semibold text-ink">
              <app-icon [img]="icons.Mail" class="h-3.5 w-3.5 text-olive" />
              Testni nalozi (nakon seed-a):
            </p>
            <div class="grid grid-cols-2 gap-1.5">
              @for (acc of accounts; track acc.mail) {
                <button
                  type="button"
                  (click)="useAccount(acc.mail, acc.pass)"
                  class="rounded border border-border bg-surface px-2 py-1 text-left hover:border-forest hover:text-ink"
                >
                  {{ acc.label }}
                </button>
              }
            </div>
          </div>
        </form>
      </div>
    </div>
  `,
})
export class LoginPage {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  protected readonly icons = Icons;
  protected readonly accounts = TEST_ACCOUNTS;

  protected readonly email = signal('admin@scoutbase.ba');
  protected readonly password = signal('ScoutAdmin2026!');
  protected readonly fieldErrors = signal<Record<string, string>>({});
  protected readonly formError = signal<string | null>(null);
  protected readonly submitting = signal(false);

  protected useAccount(mail: string, pass: string): void {
    this.email.set(mail);
    this.password.set(pass);
  }

  protected async submit(): Promise<void> {
    this.fieldErrors.set({});
    this.formError.set(null);

    const parsed = loginSchema.safeParse({ email: this.email(), password: this.password() });
    if (!parsed.success) {
      const errs: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? '_form');
        if (!errs[key]) errs[key] = issue.message;
      }
      this.fieldErrors.set(errs);
      return;
    }

    this.submitting.set(true);
    try {
      await this.auth.login(parsed.data.email, parsed.data.password);
      await this.router.navigate(['/'], { replaceUrl: true });
    } catch (err) {
      this.formError.set(
        err instanceof ApiError ? err.message : 'Prijava nije uspjela. Provjerite vezu sa serverom.'
      );
    } finally {
      this.submitting.set(false);
    }
  }
}
