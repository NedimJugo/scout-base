import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
} from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { USER_ROLE_LABELS, type UserRole } from '@scout-base/shared';
import { AuthService } from '../core/auth.service';
import { ThemeService } from '../core/theme.service';
import { IconComponent, Icons, type IconData } from '../shared/ui/icon';
import { TopographicBgComponent } from '../shared/ui/topographic-bg';
import { CommandPaletteComponent } from './command-palette';

interface NavItem {
  to: string;
  label: string;
  shortLabel: string;
  icon: IconData;
  roles?: UserRole[];
  chapter: string;
}

const NAV_ITEMS: NavItem[] = [
  { to: '/', label: 'Pregled odreda', shortLabel: 'Početna', icon: Icons.Compass, chapter: '01' },
  { to: '/members', label: 'Članovi', shortLabel: 'Članovi', icon: Icons.Users, chapter: '02' },
  { to: '/activities', label: 'Aktivnosti', shortLabel: 'Aktivnosti', icon: Icons.Tent, chapter: '03' },
  { to: '/achievements', label: 'Dodjele i funkcije', shortLabel: 'Dodjele', icon: Icons.Award, chapter: '04' },
  { to: '/fees', label: 'Članarine', shortLabel: 'Članarine', icon: Icons.Coins, chapter: '05' },
  { to: '/reports', label: 'Izvještaji', shortLabel: 'Izvještaji', icon: Icons.BarChart3, chapter: '06' },
  {
    to: '/import',
    label: 'Excel import',
    shortLabel: 'Import',
    icon: Icons.FileSpreadsheet,
    roles: ['ADMIN', 'TROOP_LEADER'],
    chapter: '07',
  },
  {
    to: '/settings',
    label: 'Postavke i šifarnici',
    shortLabel: 'Postavke',
    icon: Icons.Settings,
    roles: ['ADMIN', 'TROOP_LEADER'],
    chapter: '08',
  },
  { to: '/design-system', label: 'Design System', shortLabel: 'Dizajn', icon: Icons.Palette, chapter: '09' },
];

@Component({
  selector: 'app-shell',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterOutlet,
    RouterLink,
    RouterLinkActive,
    IconComponent,
    TopographicBgComponent,
    CommandPaletteComponent,
  ],
  host: {
    class: 'flex min-h-screen bg-paper text-ink',
    '(window:keydown)': 'onKeyDown($event)',
  },
  template: `
    <!-- Desktop sidebar (field journal) -->
    <aside class="no-print hidden w-64 shrink-0 flex-col border-r border-border bg-surface lg:flex">
      <div class="relative overflow-hidden border-b border-border bg-forest px-5 py-5 text-[#F4EFE4]">
        <app-topo-bg class="absolute inset-0 h-full w-full text-[#F4EFE4]" />
        <div class="relative z-10 flex items-center gap-3">
          <div class="flex h-10 w-10 items-center justify-center rounded-journal border border-[#F4EFE4]/25 bg-[#162C1F]">
            <app-icon [img]="icons.Compass" class="h-5 w-5 text-[#E0794E]" />
          </div>
          <div>
            <h1 class="font-display text-lg font-bold leading-tight tracking-tight">Scout Base</h1>
            <p class="text-[11px] text-[#F4EFE4]/75">Terenski dnevnik odreda</p>
          </div>
        </div>
      </div>

      <div class="p-3 border-b border-border">
        <button
          type="button"
          (click)="searchOpen.set(true)"
          class="flex w-full items-center justify-between rounded-journal border border-border bg-paper px-3 py-2 text-xs text-ink-muted transition-colors hover:border-forest hover:text-ink"
        >
          <span class="inline-flex items-center gap-2">
            <app-icon [img]="icons.Search" class="h-3.5 w-3.5" />
            Brza pretraga...
          </span>
          <kbd class="rounded border border-border bg-surface px-1.5 py-0.5 font-mono text-[10px]">Ctrl K</kbd>
        </button>
      </div>

      <nav aria-label="Glavna navigacija" class="flex-1 overflow-y-auto p-3 space-y-1">
        @for (item of visibleNav(); track item.to) {
          <a
            [routerLink]="item.to"
            routerLinkActive="bg-forest !text-[#F4EFE4] shadow-sm hover:!bg-forest"
            [routerLinkActiveOptions]="{ exact: item.to === '/' }"
            #rla="routerLinkActive"
            class="group flex items-center gap-3 rounded-journal px-3 py-2 text-sm font-medium transition-colors text-ink-muted hover:bg-surface-hover hover:text-ink"
          >
            <span [class]="'font-mono text-[10px] ' + (rla.isActive ? 'text-[#E59776]' : 'text-ink-muted/60')">
              {{ item.chapter }}
            </span>
            <app-icon [img]="item.icon" class="h-4 w-4 shrink-0" />
            <span class="truncate">{{ item.label }}</span>
          </a>
        }
      </nav>

      <div class="border-t border-border p-3 space-y-2.5">
        <button
          type="button"
          (click)="theme.toggle()"
          class="flex w-full items-center justify-between rounded-journal border border-border bg-paper px-3 py-2 text-xs font-medium text-ink hover:bg-surface-hover"
        >
          <span class="inline-flex items-center gap-2">
            @if (theme.theme() === 'dark') {
              <app-icon [img]="icons.Sun" class="h-3.5 w-3.5 text-warning" />
              Dnevni papir
            } @else {
              <app-icon [img]="icons.Flame" class="h-3.5 w-3.5 text-rust" />
              Noć na logorovanju
            }
          </span>
          <span class="font-mono text-[10px] uppercase text-ink-muted">
            {{ theme.theme() === 'dark' ? 'DARK' : 'LIGHT' }}
          </span>
        </button>

        @if (auth.user(); as user) {
          <div class="flex items-center justify-between gap-2 rounded-journal bg-paper px-3 py-2">
            <div class="min-w-0">
              <p class="truncate text-xs font-semibold text-ink">{{ user.firstName }} {{ user.lastName }}</p>
              <p class="truncate text-[11px] text-ink-muted">
                {{ roleLabels[user.role] }}{{ user.unitName ? ' · ' + user.unitName : '' }}
              </p>
            </div>
            <button
              type="button"
              (click)="logout()"
              title="Odjavi se"
              aria-label="Odjavi se"
              class="rounded p-1.5 text-ink-muted hover:bg-surface-hover hover:text-danger"
            >
              <app-icon [img]="icons.LogOut" class="h-4 w-4" />
            </button>
          </div>
        }
      </div>
    </aside>

    <!-- Main content -->
    <div class="flex min-w-0 flex-1 flex-col">
      <header class="no-print sticky top-0 z-20 flex items-center justify-between border-b border-border bg-forest px-4 py-3 text-[#F4EFE4] lg:hidden">
        <div class="flex items-center gap-2">
          <app-icon [img]="icons.Compass" class="h-5 w-5 text-[#E0794E]" />
          <span class="font-display text-base font-bold">Scout Base</span>
        </div>
        <div class="flex items-center gap-2">
          <button type="button" (click)="searchOpen.set(true)" aria-label="Brza pretraga" class="rounded-journal p-1.5 hover:bg-white/10">
            <app-icon [img]="icons.Search" class="h-4 w-4" />
          </button>
          <button type="button" (click)="theme.toggle()" aria-label="Promijeni temu" class="rounded-journal p-1.5 hover:bg-white/10">
            <app-icon [img]="theme.theme() === 'dark' ? icons.Sun : icons.Flame" class="h-4 w-4" />
          </button>
          <button type="button" (click)="logout()" aria-label="Odjavi se" class="rounded-journal p-1.5 hover:bg-white/10">
            <app-icon [img]="icons.LogOut" class="h-4 w-4" />
          </button>
        </div>
      </header>

      <main class="mx-auto w-full max-w-[1440px] flex-1 px-4 py-5 pb-24 sm:px-6 lg:px-8 lg:pb-8">
        <router-outlet />
      </main>
    </div>

    <!-- Mobile bottom navigation -->
    <nav
      aria-label="Mobilna navigacija"
      class="no-print fixed bottom-0 left-0 right-0 z-30 flex items-center justify-around border-t border-border bg-surface px-1 py-1.5 lg:hidden"
    >
      @for (item of mobileNav(); track item.to) {
        <a
          [routerLink]="item.to"
          routerLinkActive="!text-rust"
          [routerLinkActiveOptions]="{ exact: item.to === '/' }"
          class="flex flex-col items-center gap-0.5 rounded-journal px-2 py-1 text-[11px] font-medium text-ink-muted"
        >
          <app-icon [img]="item.icon" class="h-4 w-4" />
          <span>{{ item.shortLabel }}</span>
        </a>
      }
    </nav>

    <app-command-palette [open]="searchOpen()" (closed)="searchOpen.set(false)" />
  `,
})
export class AppShellComponent {
  protected readonly auth = inject(AuthService);
  protected readonly theme = inject(ThemeService);
  private readonly router = inject(Router);

  protected readonly icons = Icons;
  protected readonly roleLabels = USER_ROLE_LABELS;
  protected readonly searchOpen = signal(false);

  protected readonly visibleNav = computed(() => {
    const user = this.auth.user();
    return NAV_ITEMS.filter((item) => !item.roles || (user && item.roles.includes(user.role)));
  });
  protected readonly mobileNav = computed(() => this.visibleNav().slice(0, 5));

  protected onKeyDown(event: KeyboardEvent): void {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
      event.preventDefault();
      this.searchOpen.update((open) => !open);
    }
  }

  protected async logout(): Promise<void> {
    await this.auth.logout();
    await this.router.navigate(['/login'], { replaceUrl: true });
  }
}
