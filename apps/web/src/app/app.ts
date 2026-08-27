import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { AuthService } from './core/auth.service';
import { ThemeService } from './core/theme.service';
import { SkeletonComponent } from './shared/ui/skeleton';
import { ToastContainerComponent } from './shared/ui/toast-container';

@Component({
  selector: 'app-root',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterOutlet, SkeletonComponent, ToastContainerComponent],
  template: `
    @if (auth.loading() && !onLoginPage) {
      <div class="flex min-h-screen items-center justify-center bg-paper p-8">
        <div class="w-full max-w-md space-y-3">
          <app-skeleton class="h-10 w-2/3" />
          <app-skeleton class="h-32 w-full" />
        </div>
      </div>
    }
    <router-outlet />
    <app-toast-container />
  `,
})
export class App {
  protected readonly auth = inject(AuthService);
  protected readonly onLoginPage = window.location.pathname.startsWith('/login');

  constructor() {
    // Apply the theme right at startup (data-theme on <html>).
    inject(ThemeService);
  }
}
