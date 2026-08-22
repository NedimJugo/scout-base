import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ToastService, type ToastVariant } from '../../core/toast.service';
import { IconComponent, Icons, type IconData } from './icon';

@Component({
  selector: 'app-toast-container',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IconComponent],
  host: {
    'aria-live': 'polite',
    class: 'fixed bottom-20 right-4 z-50 flex flex-col gap-2.5 md:bottom-6 md:right-6 no-print',
  },
  template: `
    @for (t of toast.toasts(); track t.id) {
      <div
        class="animate-stamp flex items-start gap-3 rounded-journal border border-border bg-surface px-4 py-3 shadow-sm max-w-sm"
      >
        <app-icon [img]="iconFor(t.variant)" [class]="'mt-0.5 h-4 w-4 shrink-0 ' + tone(t.variant)" />
        <div class="min-w-0 flex-1">
          <span
            [class]="
              'inline-block rounded-sm border px-1.5 py-0.5 font-mono text-[10px] font-semibold tracking-widest ' +
              tone(t.variant)
            "
          >
            {{ t.stamp }}
          </span>
          <p class="mt-1 text-sm text-ink">{{ t.message }}</p>
        </div>
        <button
          type="button"
          (click)="toast.remove(t.id)"
          aria-label="Zatvori obavijest"
          class="text-ink-muted hover:text-ink"
        >
          <app-icon [img]="icons.X" class="h-4 w-4" />
        </button>
      </div>
    }
  `,
})
export class ToastContainerComponent {
  protected readonly toast = inject(ToastService);
  protected readonly icons = Icons;

  protected tone(variant: ToastVariant): string {
    return variant === 'success'
      ? 'border-success text-success'
      : variant === 'warning'
        ? 'border-warning text-warning'
        : 'border-danger text-danger';
  }

  protected iconFor(variant: ToastVariant): IconData {
    return variant === 'success'
      ? Icons.CheckCircle2
      : variant === 'warning'
        ? Icons.AlertTriangle
        : Icons.XCircle;
  }
}
