import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { TopographicBgComponent } from './topographic-bg';

/** An action below the description is projected as <x emptyAction>...</x>. */
@Component({
  selector: 'app-empty-state',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TopographicBgComponent],
  host: {
    class:
      'relative block overflow-hidden rounded-journal border border-dashed border-border-strong bg-surface px-6 py-12 text-center',
  },
  template: `
    <app-topo-bg class="absolute inset-0 h-full w-full text-forest" />
    <div class="relative z-10 mx-auto flex max-w-md flex-col items-center">
      @switch (illustration()) {
        @case ('tent') {
          <svg viewBox="0 0 120 90" class="h-24 w-32 text-forest" fill="none" aria-hidden="true">
            <path d="M12 76 H108" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
            <path d="M22 76 L60 20 L98 76 Z" fill="var(--color-olive)" fill-opacity="0.2" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round" />
            <path d="M60 20 L60 76" stroke="currentColor" stroke-width="1.8" stroke-dasharray="3 3" />
            <path d="M47 76 L60 52 L73 76" fill="var(--color-rust)" fill-opacity="0.28" stroke="var(--color-rust)" stroke-width="2" stroke-linejoin="round" />
            <path d="M60 12 L60 20" stroke="currentColor" stroke-width="2" />
            <path d="M60 12 L72 16 L60 19" fill="var(--color-rust)" />
            <circle cx="96" cy="24" r="6" stroke="var(--color-rust)" stroke-width="1.8" />
          </svg>
        }
        @case ('backpack') {
          <svg viewBox="0 0 120 90" class="h-24 w-32 text-forest" fill="none" aria-hidden="true">
            <rect x="34" y="24" width="52" height="54" rx="10" fill="var(--color-olive)" fill-opacity="0.2" stroke="currentColor" stroke-width="2.2" />
            <path d="M46 24 V18 C46 13 74 13 74 18 V24" stroke="currentColor" stroke-width="2.2" />
            <path d="M34 42 H86" stroke="currentColor" stroke-width="2" />
            <rect x="44" y="48" width="32" height="20" rx="4" fill="var(--color-rust)" fill-opacity="0.22" stroke="var(--color-rust)" stroke-width="1.8" />
            <path d="M48 36 V46 M72 36 V46" stroke="var(--color-rust)" stroke-width="2.5" stroke-linecap="round" />
          </svg>
        }
        @default {
          <svg viewBox="0 0 120 90" class="h-24 w-32 text-forest" fill="none" aria-hidden="true">
            <circle cx="60" cy="46" r="32" fill="var(--color-olive)" fill-opacity="0.16" stroke="currentColor" stroke-width="2.2" />
            <circle cx="60" cy="46" r="26" stroke="currentColor" stroke-width="1.2" stroke-dasharray="3 3" />
            <polygon points="60,22 66,46 60,42 54,46" fill="var(--color-rust)" />
            <polygon points="60,70 66,46 60,50 54,46" fill="currentColor" opacity="0.6" />
            <circle cx="60" cy="46" r="3.5" fill="var(--color-surface)" stroke="currentColor" stroke-width="1.5" />
          </svg>
        }
      }
      <h3 class="mt-3 font-display text-lg font-bold text-ink">{{ heading() }}</h3>
      <p class="mt-1 text-sm text-ink-muted">{{ description() }}</p>
      <div class="mt-5 empty:hidden"><ng-content select="[emptyAction]" /></div>
    </div>
  `,
})
export class EmptyStateComponent {
  readonly illustration = input<'tent' | 'compass' | 'backpack'>('compass');
  readonly heading = input.required<string>();
  readonly description = input.required<string>();
}
