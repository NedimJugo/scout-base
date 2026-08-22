import { ChangeDetectionStrategy, Component, computed, effect, input, output } from '@angular/core';
import { IconComponent, Icons } from './icon';

const sizeMap = {
  sm: 'max-w-md',
  md: 'max-w-xl',
  lg: 'max-w-3xl',
  xl: 'max-w-5xl',
} as const;

@Component({
  selector: 'app-modal',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IconComponent],
  template: `
    @if (open()) {
      <div
        role="dialog"
        aria-modal="true"
        [attr.aria-label]="heading()"
        class="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3 sm:p-6"
        (mousedown)="onBackdrop($event)"
      >
        <div [class]="panelClasses()">
          <div class="flex items-start justify-between gap-4 border-b border-border px-5 py-4">
            <div>
              <h2 class="font-display text-lg font-bold text-ink">{{ heading() }}</h2>
              @if (subtitle()) {
                <p class="mt-0.5 text-xs text-ink-muted">{{ subtitle() }}</p>
              }
            </div>
            <button
              type="button"
              (click)="closed.emit()"
              aria-label="Zatvori prozor"
              class="rounded-journal p-1 text-ink-muted hover:bg-surface-hover hover:text-ink"
            >
              <app-icon [img]="icons.X" class="h-5 w-5" />
            </button>
          </div>
          <div class="overflow-y-auto px-5 py-4"><ng-content /></div>
        </div>
      </div>
    }
  `,
})
export class ModalComponent {
  readonly open = input.required<boolean>();
  readonly heading = input.required<string>();
  readonly subtitle = input<string>();
  readonly size = input<keyof typeof sizeMap>('md');
  readonly closed = output<void>();

  protected readonly icons = Icons;
  protected readonly panelClasses = computed(
    () =>
      `flex max-h-[90vh] w-full flex-col rounded-journal border border-border bg-surface shadow-lg ${sizeMap[this.size()]}`
  );

  constructor() {
    effect((onCleanup) => {
      if (!this.open()) return;
      const onKeyDown = (e: KeyboardEvent) => {
        if (e.key === 'Escape') this.closed.emit();
      };
      document.addEventListener('keydown', onKeyDown);
      document.body.style.overflow = 'hidden';
      onCleanup(() => {
        document.removeEventListener('keydown', onKeyDown);
        document.body.style.overflow = '';
      });
    });
  }

  protected onBackdrop(event: MouseEvent): void {
    if (event.target === event.currentTarget) this.closed.emit();
  }
}
