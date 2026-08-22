import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { formatDateBs } from '@scout-base/shared';

/** Badge patch (skill = hexagon, LZV level = circle). */
@Component({
  selector: 'app-patch-badge',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[class]': 'hostClasses()',
    '[attr.title]': 'tooltip()',
  },
  template: `
    <svg [attr.width]="dim()" [attr.height]="dim()" viewBox="0 0 88 88" class="shrink-0" aria-hidden="true">
      @if (shape() === 'hexagon') {
        <polygon
          points="44,4 78,24 78,64 44,84 10,64 10,24"
          [attr.fill]="earned() ? color() : 'transparent'"
          [attr.fill-opacity]="earned() ? 0.16 : 0"
          [attr.stroke]="earned() ? color() : 'var(--color-border-strong)'"
          stroke-width="2.5"
        />
        <polygon
          points="44,10 72,27 72,61 44,78 16,61 16,27"
          [attr.fill]="earned() ? color() : 'var(--color-surface-hover)'"
          [attr.fill-opacity]="earned() ? 0.92 : 0.4"
          [attr.stroke]="earned() ? '#F4EFE4' : 'var(--color-border-strong)'"
          stroke-width="1.4"
          stroke-dasharray="3.5 2.5"
          [attr.class]="animate() ? 'animate-stitch' : null"
        />
      } @else {
        <circle
          cx="44"
          cy="44"
          r="39"
          [attr.fill]="earned() ? color() : 'transparent'"
          [attr.fill-opacity]="earned() ? 0.16 : 0"
          [attr.stroke]="earned() ? color() : 'var(--color-border-strong)'"
          stroke-width="2.5"
        />
        <circle
          cx="44"
          cy="44"
          r="33"
          [attr.fill]="earned() ? color() : 'var(--color-surface-hover)'"
          [attr.fill-opacity]="earned() ? 0.92 : 0.4"
          [attr.stroke]="earned() ? '#F4EFE4' : 'var(--color-border-strong)'"
          stroke-width="1.4"
          stroke-dasharray="3.5 2.5"
          [attr.class]="animate() ? 'animate-stitch' : null"
        />
      }
      <path
        d="M44 21 L47.5 34 L44 31.5 L40.5 34 Z"
        [attr.fill]="earned() ? '#F4EFE4' : 'var(--color-ink-muted)'"
        [attr.opacity]="earned() ? 0.95 : 0.45"
      />
      <text
        x="44"
        y="54"
        text-anchor="middle"
        font-family="Fraunces, Georgia, serif"
        font-weight="700"
        font-size="17"
        [attr.fill]="earned() ? '#FBF8F1' : 'var(--color-ink-muted)'"
      >
        {{ initials() }}
      </text>
      @if (earned()) {
        <circle cx="44" cy="65" r="2.2" fill="#F4EFE4" opacity="0.85" />
      }
    </svg>
    <span class="mt-1.5 max-w-[96px] text-xs font-semibold leading-tight text-ink">{{ name() }}</span>
    <span class="mt-0.5 font-mono text-[10px] tabular-nums text-ink-muted">
      {{ earned() && date() ? formattedDate() : 'U pripremi' }}
    </span>
  `,
})
export class PatchBadgeComponent {
  readonly name = input.required<string>();
  readonly shape = input<'circle' | 'hexagon'>('hexagon');
  readonly color = input('#4B6B4F');
  readonly earned = input.required<boolean>();
  readonly date = input<string | null | undefined>();
  readonly animate = input(false);
  readonly size = input<'sm' | 'md'>('md');

  protected readonly dim = computed(() => (this.size() === 'sm' ? 60 : 84));
  protected readonly initials = computed(() =>
    this.name()
      .split(/\s+/)
      .slice(0, 2)
      .map((w) => w.charAt(0).toUpperCase())
      .join('')
  );
  protected readonly formattedDate = computed(() => formatDateBs(this.date() ?? null));
  protected readonly tooltip = computed(() =>
    this.earned() && this.date()
      ? `${this.name()} — stečeno ${this.formattedDate()}`
      : `${this.name()} (nije stečeno)`
  );
  protected readonly hostClasses = computed(
    () =>
      'group flex flex-col items-center text-center transition-transform ' +
      (this.earned() ? 'hover:-translate-y-0.5' : 'opacity-65')
  );
}
