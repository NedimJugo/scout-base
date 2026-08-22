import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

const padMap = {
  none: '',
  sm: 'p-3.5',
  md: 'p-5',
  lg: 'p-6',
} as const;

@Component({
  selector: 'app-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '<ng-content />',
  host: { '[class]': 'classes()' },
})
export class CardComponent {
  readonly padding = input<keyof typeof padMap>('md');
  protected readonly classes = computed(
    () => `block rounded-journal border border-border bg-surface ${padMap[this.padding()]}`
  );
}

/** An action to the right of the title is projected as <x cardAction>...</x>. */
@Component({
  selector: 'app-card-header',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div>
      <h2 class="font-display text-lg font-bold text-ink">{{ heading() }}</h2>
      @if (subtitle()) {
        <p class="mt-0.5 text-xs text-ink-muted">{{ subtitle() }}</p>
      }
    </div>
    <div class="shrink-0 empty:hidden"><ng-content select="[cardAction]" /></div>
  `,
  host: { class: 'mb-4 flex flex-wrap items-start justify-between gap-3' },
})
export class CardHeaderComponent {
  readonly heading = input.required<string>();
  readonly subtitle = input<string | null | undefined>();
}
