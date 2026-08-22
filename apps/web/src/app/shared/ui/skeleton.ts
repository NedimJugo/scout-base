import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

@Component({
  selector: 'app-skeleton',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '',
  host: { class: 'block skeleton-paper rounded-journal', 'aria-hidden': 'true' },
})
export class SkeletonComponent {}

@Component({
  selector: 'app-table-skeleton',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [SkeletonComponent],
  host: {
    class: 'block rounded-journal border border-border bg-surface p-4 space-y-3',
    'aria-busy': 'true',
  },
  template: `
    <div class="grid gap-3" [style.grid-template-columns]="gridColumns()">
      @for (c of colList(); track $index) {
        <app-skeleton class="h-4 w-3/4" />
      }
    </div>
    <div class="border-t border-border pt-3 space-y-2.5">
      @for (r of rowList(); track $index) {
        <div class="grid gap-3" [style.grid-template-columns]="gridColumns()">
          @for (c of colList(); track $index) {
            <app-skeleton class="h-5 w-full" />
          }
        </div>
      }
    </div>
  `,
})
export class TableSkeletonComponent {
  readonly rows = input(6);
  readonly cols = input(5);
  protected readonly rowList = computed(() => Array.from({ length: this.rows() }));
  protected readonly colList = computed(() => Array.from({ length: this.cols() }));
  protected readonly gridColumns = computed(() => `repeat(${this.cols()}, minmax(0, 1fr))`);
}
