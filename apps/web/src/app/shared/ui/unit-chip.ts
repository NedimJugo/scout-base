import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

type Emblem = 'star' | 'bird' | 'feather' | 'waves' | 'compass';

function emblemFor(icon: string | null | undefined, name: string): Emblem {
  const key = (icon || name).toLowerCase();
  if (key.includes('star') || key.includes('zvjezd')) return 'star';
  if (key.includes('bird') || key.includes('orlov') || key.includes('eagle')) return 'bird';
  if (key.includes('feather') || key.includes('lastav')) return 'feather';
  if (key.includes('waves') || key.includes('vidr')) return 'waves';
  return 'compass';
}

@Component({
  selector: 'app-unit-chip',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[class]': 'classes()',
    '[style.border-color]': 'name() ? hex() + "55" : null',
    '[style.background-color]': 'name() ? hex() + "18" : null',
    '[style.color]': 'name() ? hex() : null',
  },
  template: `
    @switch (emblem()) {
      @case ('star') {
        <svg viewBox="0 0 16 16" class="h-3.5 w-3.5 shrink-0" fill="currentColor" aria-hidden="true">
          <path d="M8 1.5l1.9 4 4.4.6-3.2 3.1.8 4.3L8 11.4l-3.9 2.1.8-4.3L1.7 6.1l4.4-.6L8 1.5z" />
        </svg>
      }
      @case ('bird') {
        <svg viewBox="0 0 16 16" class="h-3.5 w-3.5 shrink-0" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true">
          <path d="M2 11c2.5-4.5 5.5-6 12-7-2 2.8-3.5 5-6.5 6.5M5 12.5c2-1 4-1.2 7-1" stroke-linecap="round" />
        </svg>
      }
      @case ('feather') {
        <svg viewBox="0 0 16 16" class="h-3.5 w-3.5 shrink-0" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true">
          <path d="M2 6l4 2.5L8 4l2 4.5L14 6l-3.5 5L8 9.5 5.5 11 2 6z" stroke-linejoin="round" />
        </svg>
      }
      @case ('waves') {
        <svg viewBox="0 0 16 16" class="h-3.5 w-3.5 shrink-0" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true">
          <path d="M1.5 6c1.5-1.5 3-1.5 4.5 0s3 1.5 4.5 0 3-1.5 4 0M1.5 10.5c1.5-1.5 3-1.5 4.5 0s3 1.5 4.5 0 3-1.5 4 0" stroke-linecap="round" />
        </svg>
      }
      @default {
        <svg viewBox="0 0 16 16" class="h-3.5 w-3.5 shrink-0" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">
          <circle cx="8" cy="8" r="6" />
          <polygon points="8,4 9.5,8 8,12 6.5,8" fill="currentColor" stroke="none" />
        </svg>
      }
    }
    <span>{{ name() || 'Bez voda' }}</span>
  `,
})
export class UnitChipComponent {
  readonly name = input<string | null | undefined>();
  readonly color = input<string | null | undefined>();
  readonly icon = input<string | null | undefined>();
  readonly size = input<'sm' | 'md'>('sm');

  protected readonly hex = computed(() => this.color() || '#1F3D2B');
  protected readonly emblem = computed(() =>
    this.name() ? emblemFor(this.icon(), this.name()!) : 'compass'
  );
  protected readonly classes = computed(() => {
    const sm = this.size() === 'sm';
    if (!this.name()) {
      return (
        'inline-flex items-center gap-1.5 rounded-sm border border-border bg-paper px-2 py-0.5 text-ink-muted ' +
        (sm ? 'text-xs' : 'text-sm px-2.5 py-1')
      );
    }
    return (
      'inline-flex items-center gap-1.5 rounded-sm border font-medium ' +
      (sm ? 'px-2 py-0.5 text-xs' : 'px-2.5 py-1 text-sm')
    );
  });
}
