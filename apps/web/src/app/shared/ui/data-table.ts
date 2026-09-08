import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  Directive,
  TemplateRef,
  computed,
  contentChildren,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { IconComponent, Icons } from './icon';

export interface TableColumn {
  id: string;
  header: string;
  sortable?: boolean;
  /** Whether the column can be hidden from the columns menu (default: yes). */
  hideable?: boolean;
}

export interface TablePagination {
  page: number;
  totalPages: number;
  total: number;
}

/** Cell content: <ng-template appCell="fullName" let-row>...</ng-template> */
@Directive({ selector: 'ng-template[appCell]' })
export class TableCellDirective {
  readonly column = input.required<string>({ alias: 'appCell' });
  readonly template = inject<TemplateRef<{ $implicit: unknown }>>(TemplateRef);
}

/** Custom column header: <ng-template appHeaderCell="select">...</ng-template> */
@Directive({ selector: 'ng-template[appHeaderCell]' })
export class TableHeaderCellDirective {
  readonly column = input.required<string>({ alias: 'appHeaderCell' });
  readonly template = inject<TemplateRef<unknown>>(TemplateRef);
}

const PAGER_BUTTON =
  'rounded-journal border border-border bg-surface px-3 py-1.5 font-medium text-ink hover:bg-surface-hover disabled:cursor-not-allowed disabled:opacity-45';

@Component({
  selector: 'app-data-table',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgTemplateOutlet, IconComponent],
  host: { class: 'block' },
  template: `
    @if (data().length === 0) {
      <ng-content select="[tableEmpty]" />
    } @else {
      <div class="space-y-2.5">
        @if (enableColumnPicker()) {
          <div class="relative flex justify-end">
            <button
              type="button"
              (click)="pickerOpen.set(!pickerOpen())"
              class="inline-flex items-center gap-1.5 rounded-journal border border-border bg-surface px-2.5 py-1.5 text-xs font-medium text-ink-muted hover:bg-surface-hover hover:text-ink"
            >
              <app-icon [img]="icons.Columns3" class="h-3.5 w-3.5" />
              Kolone
            </button>
            @if (pickerOpen()) {
              <div class="absolute right-0 top-9 z-30 w-52 rounded-journal border border-border bg-surface p-2.5 shadow-md">
                <p class="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-ink-muted">Prikaz kolona</p>
                <div class="space-y-1">
                  @for (col of hideableColumns(); track col.id) {
                    <label class="flex cursor-pointer items-center gap-2 rounded px-1.5 py-1 text-xs text-ink hover:bg-surface-hover">
                      <input
                        type="checkbox"
                        [checked]="!hidden().has(col.id)"
                        (change)="toggleColumn(col.id)"
                        class="accent-forest"
                      />
                      <span>{{ col.header || col.id }}</span>
                    </label>
                  }
                </div>
              </div>
            }
          </div>
        }

        <div class="overflow-x-auto rounded-journal border border-border bg-surface">
          <table class="w-full border-collapse text-left text-sm">
            <thead class="sticky top-0 z-10 border-b border-border bg-paper text-xs font-semibold uppercase tracking-wider text-ink-muted">
              <tr>
                @for (col of visibleColumns(); track col.id) {
                  <th class="whitespace-nowrap px-3.5 py-2.5">
                    @if (headerTemplates().get(col.id); as headerTpl) {
                      <ng-container [ngTemplateOutlet]="headerTpl" />
                    } @else if (col.sortable && sortable()) {
                      <button
                        type="button"
                        (click)="sortChange.emit(col.id)"
                        class="inline-flex items-center gap-1 uppercase hover:text-ink"
                      >
                        {{ col.header }}
                        @if (sortBy() === col.id) {
                          <app-icon
                            [img]="sortDir() === 'asc' ? icons.ArrowUp : icons.ArrowDown"
                            class="h-3.5 w-3.5 text-rust"
                          />
                        }
                      </button>
                    } @else {
                      {{ col.header }}
                    }
                  </th>
                }
              </tr>
            </thead>
            <tbody class="divide-y divide-border">
              @for (row of data(); track $index) {
                <tr class="transition-colors hover:bg-surface-hover/80">
                  @for (col of visibleColumns(); track col.id) {
                    <td class="px-3.5 py-2.5 align-middle">
                      @if (cellTemplates().get(col.id); as cellTpl) {
                        <ng-container [ngTemplateOutlet]="cellTpl" [ngTemplateOutletContext]="{ $implicit: row }" />
                      }
                    </td>
                  }
                </tr>
              }
            </tbody>
          </table>
        </div>

        @if (pagination(); as p) {
          @if (p.totalPages > 1) {
            <div class="flex flex-wrap items-center justify-between gap-2 text-xs text-ink-muted">
              <span class="tabular-nums">
                Stranica <strong class="text-ink">{{ p.page }}</strong> od
                <strong class="text-ink">{{ p.totalPages }}</strong> · Ukupno
                <strong class="text-ink">{{ p.total }}</strong> zapisa
              </span>
              <div class="flex items-center gap-1.5">
                <button type="button" [disabled]="p.page <= 1" (click)="pageChange.emit(p.page - 1)" class="${PAGER_BUTTON}">
                  Prethodna
                </button>
                <button
                  type="button"
                  [disabled]="p.page >= p.totalPages"
                  (click)="pageChange.emit(p.page + 1)"
                  class="${PAGER_BUTTON}"
                >
                  Sljedeća
                </button>
              </div>
            </div>
          }
        }
      </div>
    }
  `,
})
export class DataTableComponent {
  readonly data = input.required<readonly unknown[]>();
  readonly columns = input.required<TableColumn[]>();
  readonly sortBy = input<string>();
  readonly sortDir = input<'asc' | 'desc'>('asc');
  /** Whether the table emits sortChange (sorting is done on the server). */
  readonly sortable = input(false);
  readonly enableColumnPicker = input(false);
  readonly initiallyHidden = input<string[]>([]);
  readonly pagination = input<TablePagination | null>(null);

  readonly sortChange = output<string>();
  readonly pageChange = output<number>();

  protected readonly icons = Icons;
  protected readonly pickerOpen = signal(false);
  private readonly hiddenOverride = signal<Set<string> | null>(null);

  private readonly cellDefs = contentChildren(TableCellDirective);
  private readonly headerDefs = contentChildren(TableHeaderCellDirective);

  protected readonly hidden = computed(
    () => this.hiddenOverride() ?? new Set(this.initiallyHidden())
  );
  protected readonly visibleColumns = computed(() =>
    this.columns().filter((col) => !this.hidden().has(col.id))
  );
  protected readonly hideableColumns = computed(() =>
    this.columns().filter((col) => col.hideable !== false)
  );
  protected readonly cellTemplates = computed(
    () => new Map(this.cellDefs().map((def) => [def.column(), def.template]))
  );
  protected readonly headerTemplates = computed(
    () => new Map(this.headerDefs().map((def) => [def.column(), def.template]))
  );

  protected toggleColumn(id: string): void {
    const next = new Set(this.hidden());
    if (next.has(id)) next.delete(id);
    else next.add(id);
    this.hiddenOverride.set(next);
  }
}
