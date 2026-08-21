import { ChangeDetectionStrategy, Component, booleanAttribute, computed, input } from '@angular/core';

export type ButtonVariant = 'primary' | 'accent' | 'secondary' | 'ghost' | 'danger';
export type ButtonSize = 'sm' | 'md' | 'lg';

const variantClasses: Record<ButtonVariant, string> = {
  primary: 'bg-forest text-[#F4EFE4] hover:bg-forest-soft border border-forest',
  accent: 'bg-rust text-[#FBF8F1] hover:bg-rust-hover border border-rust',
  secondary: 'bg-surface text-ink hover:bg-surface-hover border border-border',
  ghost: 'bg-transparent text-ink hover:bg-surface-hover border border-transparent',
  danger: 'bg-danger text-[#FBF8F1] hover:opacity-90 border border-danger',
};

const sizeClasses: Record<ButtonSize, string> = {
  sm: 'px-2.5 py-1.5 text-xs gap-1.5',
  md: 'px-3.5 py-2 text-sm gap-2',
  lg: 'px-5 py-2.5 text-sm gap-2',
};

/** Usage: <button appButton variant="accent" size="sm" [loading]="x">...</button> */
@Component({
  selector: 'button[appButton]',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (loading()) {
      <span
        aria-hidden="true"
        class="h-3.5 w-3.5 rounded-full border-2 border-current border-t-transparent animate-spin"
      ></span>
    }
    <ng-content />
  `,
  host: {
    '[class]': 'classes()',
    '[attr.type]': 'type()',
    '[disabled]': 'disabled() || loading()',
  },
})
export class ButtonComponent {
  readonly variant = input<ButtonVariant>('primary');
  readonly size = input<ButtonSize>('md');
  readonly loading = input(false, { transform: booleanAttribute });
  readonly disabled = input(false, { transform: booleanAttribute });
  readonly type = input<'button' | 'submit'>('button');

  protected readonly classes = computed(
    () =>
      'inline-flex items-center justify-center rounded-journal font-medium transition-colors ' +
      'disabled:cursor-not-allowed disabled:opacity-55 ' +
      `${variantClasses[this.variant()]} ${sizeClasses[this.size()]}`
  );
}
