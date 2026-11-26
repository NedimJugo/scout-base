import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { Router } from '@angular/router';
import { formatDateBs } from '@scout-base/shared';
import { apiRequest } from '../core/api';
import { IconComponent, Icons } from '../shared/ui/icon';
import { UnitChipComponent } from '../shared/ui/unit-chip';

interface SearchResponse {
  members: Array<{
    id: string;
    fullName: string;
    nickname: string | null;
    unitName: string | null;
    unitColor: string | null;
    ageText: string;
    active: boolean;
  }>;
  activities: Array<{ id: string; name: string; typeName: string; startDate: string | null }>;
  reports: Array<{ id: string; name: string; category: string }>;
}

const EMPTY: SearchResponse = { members: [], activities: [], reports: [] };

const ROW_BUTTON =
  'flex w-full items-center justify-between gap-2 rounded-journal px-2.5 py-2 text-left text-sm hover:bg-surface-hover';
const SECTION_TITLE = 'mb-1.5 px-2 text-[11px] font-semibold uppercase tracking-wider text-ink-muted';

@Component({
  selector: 'app-command-palette',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IconComponent, UnitChipComponent],
  template: `
    @if (open()) {
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Brza pretraga"
        class="fixed inset-0 z-50 flex items-start justify-center bg-black/50 p-4 pt-16 sm:pt-24"
        (mousedown)="onBackdrop($event)"
      >
        <div class="w-full max-w-xl overflow-hidden rounded-journal border border-border bg-surface shadow-xl">
          <div class="flex items-center gap-3 border-b border-border px-4 py-3">
            <app-icon [img]="icons.Search" class="h-4 w-4 text-ink-muted" />
            <input
              #searchInput
              type="text"
              [value]="query()"
              (input)="query.set($any($event.target).value)"
              placeholder="Pretraži članove, aktivnosti, izvještaje..."
              class="flex-1 bg-transparent text-sm text-ink outline-none placeholder:text-ink-muted"
            />
            <button type="button" (click)="closed.emit()" class="rounded p-1 text-ink-muted hover:bg-surface-hover hover:text-ink">
              <app-icon [img]="icons.X" class="h-4 w-4" />
            </button>
          </div>

          <div class="max-h-96 overflow-y-auto p-3 space-y-4">
            @if (trimmed().length < 2) {
              <div class="py-6 text-center text-xs text-ink-muted">
                <app-icon [img]="icons.Compass" class="mx-auto mb-2 block h-6 w-6 text-olive" />
                Unesite najmanje 2 znaka za brzu pretragu kroz dnevnik odreda.
              </div>
            } @else if (loading()) {
              <div class="py-6 text-center text-xs text-ink-muted">Pretraga u toku...</div>
            } @else if (!hasAny()) {
              <div class="py-6 text-center text-xs text-ink-muted">Nema rezultata za "{{ query() }}".</div>
            } @else {
              @if (results().members.length > 0) {
                <div>
                  <p class="${SECTION_TITLE}">Članovi</p>
                  <div class="space-y-1">
                    @for (m of results().members; track m.id) {
                      <button type="button" (click)="go('/members/' + m.id)" class="${ROW_BUTTON}">
                        <div class="flex items-center gap-2 min-w-0">
                          <app-icon [img]="icons.Users" class="h-4 w-4 shrink-0 text-forest" />
                          <span class="truncate font-medium text-ink">{{ m.fullName }}</span>
                          @if (m.nickname) {
                            <span class="text-xs text-ink-muted">({{ m.nickname }})</span>
                          }
                        </div>
                        <div class="flex items-center gap-2 shrink-0">
                          <app-unit-chip [name]="m.unitName" [color]="m.unitColor" />
                        </div>
                      </button>
                    }
                  </div>
                </div>
              }

              @if (results().activities.length > 0) {
                <div>
                  <p class="${SECTION_TITLE}">Aktivnosti</p>
                  <div class="space-y-1">
                    @for (a of results().activities; track a.id) {
                      <button type="button" (click)="go('/activities', { selected: a.id })" class="${ROW_BUTTON}">
                        <div class="flex items-center gap-2 min-w-0">
                          <app-icon [img]="icons.Tent" class="h-4 w-4 shrink-0 text-rust" />
                          <span class="truncate font-medium text-ink">{{ a.name }}</span>
                        </div>
                        <span class="font-mono text-xs tabular-nums text-ink-muted">{{ formatDate(a.startDate) }}</span>
                      </button>
                    }
                  </div>
                </div>
              }

              @if (results().reports.length > 0) {
                <div>
                  <p class="${SECTION_TITLE}">Gotovi izvještaji</p>
                  <div class="space-y-1">
                    @for (r of results().reports; track r.id) {
                      <button type="button" (click)="go('/reports', { preset: r.id })" class="${ROW_BUTTON}">
                        <div class="flex items-center gap-2 min-w-0">
                          <app-icon [img]="icons.FileText" class="h-4 w-4 shrink-0 text-olive" />
                          <span class="truncate font-medium text-ink">{{ r.name }}</span>
                        </div>
                        <span class="text-xs text-ink-muted">{{ r.category }}</span>
                      </button>
                    }
                  </div>
                </div>
              }
            }
          </div>
        </div>
      </div>
    }
  `,
})
export class CommandPaletteComponent {
  readonly open = input.required<boolean>();
  readonly closed = output<void>();

  private readonly router = inject(Router);
  protected readonly icons = Icons;
  protected readonly formatDate = formatDateBs;

  protected readonly query = signal('');
  protected readonly results = signal<SearchResponse>(EMPTY);
  protected readonly loading = signal(false);
  protected readonly trimmed = computed(() => this.query().trim());
  protected readonly hasAny = computed(() => {
    const r = this.results();
    return r.members.length > 0 || r.activities.length > 0 || r.reports.length > 0;
  });

  private readonly searchInput = viewChild<ElementRef<HTMLInputElement>>('searchInput');

  constructor() {
    // Open/close: reset state, Escape closes, focus the input.
    effect((onCleanup) => {
      if (!this.open()) {
        untracked(() => {
          this.query.set('');
          this.results.set(EMPTY);
        });
        return;
      }
      const onKey = (e: KeyboardEvent) => {
        if (e.key === 'Escape') this.closed.emit();
      };
      document.addEventListener('keydown', onKey);
      onCleanup(() => document.removeEventListener('keydown', onKey));
    });

    effect(() => {
      this.searchInput()?.nativeElement.focus();
    });

    // Debounced search (180 ms).
    effect((onCleanup) => {
      const q = this.trimmed();
      if (!this.open() || q.length < 2) {
        untracked(() => this.results.set(EMPTY));
        return;
      }
      const timer = window.setTimeout(async () => {
        this.loading.set(true);
        try {
          this.results.set(await apiRequest<SearchResponse>(`/search?q=${encodeURIComponent(q)}`));
        } catch {
          // a transient search error is ignored
        } finally {
          this.loading.set(false);
        }
      }, 180);
      onCleanup(() => window.clearTimeout(timer));
    });
  }

  protected go(path: string, queryParams?: Record<string, string>): void {
    void this.router.navigate([path], { queryParams });
    this.closed.emit();
  }

  protected onBackdrop(event: MouseEvent): void {
    if (event.target === event.currentTarget) this.closed.emit();
  }
}
