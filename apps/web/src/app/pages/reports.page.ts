import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  formatDateBs,
  REPORT_ENTITY_LABELS,
  REPORT_FIELD_WHITELIST,
  type ReportAggregation,
  type ReportChartType,
  type ReportDefinition,
  type ReportEntity,
  type ReportFilterGroup,
  type ReportOperator,
} from '@scout-base/shared';
import { apiDownload, apiRequest, errorMessage } from '../core/api';
import { labelOptions, type SelectOption } from '../core/catalogs';
import { QueryClient, injectQuery } from '../core/query';
import { ToastService } from '../core/toast.service';
import { ButtonComponent } from '../shared/ui/button';
import { CardComponent, CardHeaderComponent } from '../shared/ui/card';
import { ChartComponent } from '../shared/ui/chart';
import { InputComponent, SelectComponent } from '../shared/ui/form-controls';
import { IconComponent, Icons } from '../shared/ui/icon';
import { ModalComponent } from '../shared/ui/modal';

interface PredefinedReport {
  id: string;
  name: string;
  description: string;
  category: string;
  definition: ReportDefinition;
}

interface SavedTemplate {
  id: string;
  name: string;
  description: string | null;
  definition: ReportDefinition;
}

interface ReportMetaResp {
  predefined: PredefinedReport[];
  templates: SavedTemplate[];
}

type CellValue = string | number | boolean | null;

interface ReportResult {
  title: string;
  entity: ReportEntity;
  columns: Array<{ key: string; label: string; type: string }>;
  rows: Array<Record<string, CellValue>>;
  totalRows: number;
  grouped: boolean;
  chartData: Array<{ name: string; value: number }>;
  generatedAt: string;
}

type ReportCondition = ReportFilterGroup['conditions'][number];

const OPERATOR_LABELS: Record<ReportOperator, string> = {
  eq: 'Jednako (=)',
  neq: 'Nije jednako (≠)',
  contains: 'Sadrži',
  startsWith: 'Počinje sa',
  gt: 'Veće od (>)',
  gte: 'Veće ili jednako (≥)',
  lt: 'Manje od (<)',
  lte: 'Manje ili jednako (≤)',
  between: 'Između',
  in: 'U listi (zarezom)',
  isEmpty: 'Je prazno',
  isNotEmpty: 'Nije prazno',
  thisYear: 'Ova godina',
  last12Months: 'Zadnjih 12 mjeseci',
  last30Days: 'Zadnjih 30 dana',
};

const NO_VALUE_OPERATORS: ReportOperator[] = ['isEmpty', 'isNotEmpty', 'thisYear', 'last12Months', 'last30Days'];
const CHART_COLORS = ['#1F3D2B', '#C2562B', '#6B7F4E', '#2F6F73', '#B5832A', '#8C5327'];

const DEFAULT_DEFINITION: ReportDefinition = {
  entity: 'members',
  columns: ['fullName', 'unitName', 'category', 'ageYears', 'active'],
  filterGroups: [{ logic: 'AND', conditions: [] }],
  groupLogic: 'AND',
  groupBy: null,
  aggregations: [],
  sortBy: 'fullName',
  sortDir: 'asc',
  chartType: 'none',
  title: 'Prilagođeni izvještaj članova',
};

@Component({
  selector: 'app-reports-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    ButtonComponent,
    CardComponent,
    CardHeaderComponent,
    ChartComponent,
    InputComponent,
    SelectComponent,
    IconComponent,
    ModalComponent,
  ],
  template: `
    <div class="space-y-6">
      <div class="no-print flex flex-wrap items-end justify-between gap-4">
        <div>
          <p class="font-mono text-[11px] uppercase tracking-widest text-olive">Poglavlje 06</p>
          <h1 class="font-display text-2xl font-bold text-ink">Izvještaji i analitika</h1>
          <p class="text-sm text-ink-muted">
            Dinamički Report Builder sa sačuvanim šablonima, gotovim izvještajima odreda i eksportom u Excel, PDF (memorandum) i CSV.
          </p>
        </div>
      </div>

      <!-- Preset reports and saved templates -->
      <div class="no-print grid gap-6 lg:grid-cols-3">
        <app-card class="lg:col-span-2">
          <app-card-header
            heading="Gotovi izvještaji (jednim klikom)"
            subtitle="Predefinisani šabloni za sastanke, savez, takmičenja i kontrolu kvaliteta podataka"
          />
          <div class="grid gap-3 sm:grid-cols-2">
            @for (p of meta.data()?.predefined ?? []; track p.id) {
              <button
                type="button"
                (click)="loadAndRun(p.definition)"
                class="rounded-journal border border-border bg-paper p-3 text-left transition-colors hover:border-forest hover:bg-surface-hover"
              >
                <span class="font-mono text-[10px] uppercase tracking-wider text-rust">{{ p.category }}</span>
                <p class="mt-0.5 text-sm font-semibold text-ink">{{ p.name }}</p>
                <p class="mt-1 text-xs text-ink-muted">{{ p.description }}</p>
              </button>
            }
          </div>
        </app-card>

        <app-card>
          <app-card-header heading="Sačuvani šabloni" subtitle="Vaši vlastiti izvještaji" />
          @if ((meta.data()?.templates ?? []).length === 0) {
            <p class="text-xs text-ink-muted">
              Još nemate sačuvanih šablona. Podesite builder ispod i kliknite "Sačuvaj šablon".
            </p>
          } @else {
            <ul class="space-y-2">
              @for (tpl of meta.data()!.templates; track tpl.id) {
                <li class="flex items-center justify-between gap-2 rounded-journal border border-border bg-paper px-3 py-2">
                  <button type="button" (click)="loadAndRun(tpl.definition)" class="min-w-0 flex-1 text-left">
                    <p class="flex items-center gap-1.5 truncate text-xs font-semibold text-ink hover:text-rust">
                      <app-icon [img]="icons.Bookmark" class="h-3.5 w-3.5 shrink-0 text-olive" />
                      {{ tpl.name }}
                    </p>
                  </button>
                  <button type="button" (click)="deleteTemplate(tpl.id)" aria-label="Obriši šablon" class="text-ink-muted hover:text-danger">
                    <app-icon [img]="icons.Trash2" class="h-3.5 w-3.5" />
                  </button>
                </li>
              }
            </ul>
          }
        </app-card>
      </div>

      <!-- Dynamic report builder -->
      <app-card class="no-print space-y-5">
        <app-card-header
          heading="Dinamički Report Builder"
          subtitle="Sva polja i operatori validiraju se prema sigurnoj whitelisti na backendu."
        >
          <div cardAction class="flex flex-wrap gap-2">
            <button appButton variant="secondary" size="sm" (click)="saveOpen.set(true)">
              <app-icon [img]="icons.Save" class="h-3.5 w-3.5" /> Sačuvaj šablon
            </button>
            <button appButton variant="accent" size="sm" [loading]="running()" (click)="run(def())">
              <app-icon [img]="icons.Play" class="h-3.5 w-3.5" /> Pokreni izvještaj
            </button>
          </div>
        </app-card-header>

        <!-- 1. Entity and title -->
        <div class="grid gap-3 sm:grid-cols-3">
          <app-select
            label="1. Osnovni entitet"
            [ngModel]="def().entity"
            (ngModelChange)="changeEntity($event)"
            [options]="entityOptions"
          />
          <div class="sm:col-span-2">
            <app-input
              label="Naslov izvještaja (za zaglavlje i PDF memorandum)"
              [ngModel]="def().title ?? ''"
              (ngModelChange)="patch({ title: $event })"
            />
          </div>
        </div>

        <!-- 2. Columns -->
        <div>
          <p class="mb-2 text-xs font-semibold uppercase tracking-wide text-ink-muted">
            2. Kolone za prikaz ({{ def().columns.length }} odabrano)
          </p>
          <div class="flex flex-wrap gap-2">
            @for (f of entityFields(); track f.key) {
              <button
                type="button"
                (click)="toggleColumn(f.key)"
                [class]="
                  'rounded-sm border px-2.5 py-1 text-xs font-medium transition-colors ' +
                  (def().columns.includes(f.key) ? 'border-forest bg-forest text-[#F4EFE4]' : 'border-border bg-paper text-ink-muted hover:text-ink')
                "
              >
                {{ f.label }}
              </button>
            }
          </div>
        </div>

        <!-- 3. Filters (AND / OR groups) -->
        <div class="space-y-3">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <p class="text-xs font-semibold uppercase tracking-wide text-ink-muted">3. Filteri (AND / OR grupe)</p>
            <div class="flex items-center gap-2">
              <app-select
                [ngModel]="def().groupLogic"
                (ngModelChange)="patch({ groupLogic: $event })"
                [options]="betweenGroupOptions"
              />
              <button appButton variant="secondary" size="sm" (click)="addGroup()">
                <app-icon [img]="icons.Plus" class="h-3.5 w-3.5" /> Nova grupa
              </button>
            </div>
          </div>

          @for (grp of def().filterGroups; track $index; let gIdx = $index) {
            <div class="rounded-journal border border-border bg-paper p-3 space-y-2.5">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <div class="flex items-center gap-2">
                  <span class="font-mono text-xs font-semibold text-forest">Grupa #{{ gIdx + 1 }}</span>
                  <app-select
                    [ngModel]="grp.logic"
                    (ngModelChange)="updateGroup(gIdx, { logic: $event })"
                    [options]="withinGroupOptions"
                  />
                </div>
                <div class="flex gap-1.5">
                  <button appButton variant="secondary" size="sm" (click)="addCondition(gIdx)">
                    <app-icon [img]="icons.Plus" class="h-3.5 w-3.5" /> Uslov
                  </button>
                  @if (def().filterGroups.length > 1) {
                    <button appButton variant="ghost" size="sm" aria-label="Obriši grupu" (click)="removeGroup(gIdx)">
                      <app-icon [img]="icons.Trash2" class="h-3.5 w-3.5 text-danger" />
                    </button>
                  }
                </div>
              </div>

              @for (cond of grp.conditions; track $index; let cIdx = $index) {
                <div class="grid items-center gap-2 sm:grid-cols-12">
                  <div class="sm:col-span-4">
                    <app-select
                      [ngModel]="cond.field"
                      (ngModelChange)="updateCondition(gIdx, cIdx, { field: $event })"
                      [options]="fieldOptions()"
                    />
                  </div>
                  <div class="sm:col-span-3">
                    <app-select
                      [ngModel]="cond.operator"
                      (ngModelChange)="updateCondition(gIdx, cIdx, { operator: $event })"
                      [options]="operatorOptions"
                    />
                  </div>
                  <div class="sm:col-span-4 flex gap-1.5">
                    @if (needsValue(cond.operator)) {
                      <app-input
                        class="flex-1"
                        [ngModel]="asText(cond.value)"
                        placeholder="Vrijednost..."
                        (ngModelChange)="updateCondition(gIdx, cIdx, { value: $event })"
                      />
                    }
                    @if (cond.operator === 'between') {
                      <app-input
                        class="flex-1"
                        [ngModel]="asText(cond.valueTo)"
                        placeholder="Do..."
                        (ngModelChange)="updateCondition(gIdx, cIdx, { valueTo: $event })"
                      />
                    }
                  </div>
                  <div class="sm:col-span-1 flex justify-end">
                    <button
                      type="button"
                      aria-label="Obriši uslov"
                      (click)="removeCondition(gIdx, cIdx)"
                      class="rounded p-1.5 text-ink-muted hover:text-danger"
                    >
                      <app-icon [img]="icons.Trash2" class="h-4 w-4" />
                    </button>
                  </div>
                </div>
              }
            </div>
          }
        </div>

        <!-- 4. Grouping, aggregation and chart -->
        <div class="grid gap-3 sm:grid-cols-4 border-t border-border pt-4">
          <app-select
            label="4. Grupisanje po polju"
            [ngModel]="def().groupBy ?? ''"
            (ngModelChange)="changeGroupBy($event)"
            placeholder="Bez grupisanja (detaljna tabela)"
            [options]="groupableOptions()"
          />
          @if (def().groupBy) {
            <app-select
              label="Agregacija"
              [ngModel]="def().aggregations[0]?.op ?? 'count'"
              (ngModelChange)="changeAggregationOp($event)"
              [options]="aggregationOptions"
            />
            <app-select
              label="Polje za agregaciju"
              [ngModel]="def().aggregations[0]?.field ?? def().groupBy"
              (ngModelChange)="changeAggregationField($event)"
              [options]="fieldOptions()"
            />
            <app-select
              label="Tip grafikona"
              [ngModel]="def().chartType"
              (ngModelChange)="patch({ chartType: $event })"
              [options]="chartOptions"
            />
          }
        </div>
      </app-card>

      <!-- Result, export and print -->
      @if (result(); as res) {
        <app-card class="print-card space-y-5">
          <div class="print-only hidden border-b-2 border-forest pb-3 mb-4">
            <h1 class="font-display text-xl font-bold text-forest">ODRED IZVIĐAČA — SCOUT BASE</h1>
            <p class="text-xs text-ink-muted">Službeni izvještaj · Generisano: {{ formatDate(res.generatedAt) }}</p>
          </div>

          <div class="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 class="font-display text-xl font-bold text-ink">{{ res.title }}</h2>
              <p class="text-xs text-ink-muted tabular-nums">
                Pronađeno redova: <strong>{{ res.totalRows }}</strong> · Generisano {{ formatDate(res.generatedAt) }}
              </p>
            </div>
            <div class="no-print flex flex-wrap gap-2">
              <button appButton variant="secondary" size="sm" [loading]="exporting() === 'xlsx'" (click)="exportAs('xlsx')">
                <app-icon [img]="icons.FileSpreadsheet" class="h-3.5 w-3.5 text-success" /> Excel (.xlsx)
              </button>
              <button appButton variant="secondary" size="sm" [loading]="exporting() === 'pdf'" (click)="exportAs('pdf')">
                <app-icon [img]="icons.FileText" class="h-3.5 w-3.5 text-rust" /> PDF Memorandum
              </button>
              <button appButton variant="secondary" size="sm" [loading]="exporting() === 'csv'" (click)="exportAs('csv')">
                <app-icon [img]="icons.Download" class="h-3.5 w-3.5" /> CSV
              </button>
              <button appButton variant="secondary" size="sm" (click)="print()">
                <app-icon [img]="icons.Printer" class="h-3.5 w-3.5" /> Štampaj
              </button>
            </div>
          </div>

          @if (res.grouped && res.chartData.length > 0 && def().chartType !== 'none') {
            <div class="h-64 w-full rounded-journal border border-border bg-paper p-3">
              <app-chart
                [type]="chartKind()"
                [data]="res.chartData"
                [colors]="chartColors"
                [outerRadius]="85"
                [showLabels]="def().chartType === 'pie'"
                seriesName="Vrijednost"
              />
            </div>
          }

          <div class="overflow-x-auto rounded-journal border border-border">
            <table class="w-full text-left text-sm">
              <thead class="border-b border-border bg-forest text-xs uppercase text-[#F4EFE4]">
                <tr>
                  @for (c of res.columns; track c.key) {
                    <th class="whitespace-nowrap px-3.5 py-2.5">{{ c.label }}</th>
                  }
                </tr>
              </thead>
              <tbody class="divide-y divide-border">
                @for (row of res.rows; track $index) {
                  <tr class="hover:bg-surface-hover/70">
                    @for (c of res.columns; track c.key) {
                      <td [class]="'px-3.5 py-2 ' + (c.type === 'number' || c.type === 'date' ? 'font-mono text-xs tabular-nums' : '')">
                        {{ formatCell(row[c.key] ?? null, c.type) }}
                      </td>
                    }
                  </tr>
                }
              </tbody>
            </table>
          </div>
        </app-card>
      }

      <app-modal [open]="saveOpen()" (closed)="saveOpen.set(false)" heading="Sačuvaj izvještaj kao šablon" size="sm">
        <div class="space-y-4">
          <app-input
            label="Naziv šablona"
            required
            [(ngModel)]="tplName"
            placeholder="npr. Aktivne Vidre za ljetno logorovanje"
          />
          <app-input label="Kratak opis (opcionalno)" [(ngModel)]="tplDesc" />
          <div class="flex justify-end gap-2">
            <button appButton variant="secondary" (click)="saveOpen.set(false)">Odustani</button>
            <button appButton variant="accent" (click)="saveTemplate()">Sačuvaj šablon</button>
          </div>
        </div>
      </app-modal>
    </div>
  `,
})
export class ReportsPage {
  /** ?preset= query parameter (e.g. from quick search). */
  readonly preset = input<string>();

  private readonly toast = inject(ToastService);
  private readonly queryClient = inject(QueryClient);

  protected readonly icons = Icons;
  protected readonly formatDate = formatDateBs;
  protected readonly chartColors = CHART_COLORS;
  protected readonly entityOptions = labelOptions(REPORT_ENTITY_LABELS);
  protected readonly operatorOptions = labelOptions(OPERATOR_LABELS);
  protected readonly betweenGroupOptions: SelectOption[] = [
    { value: 'AND', label: 'Između grupa: I (AND)' },
    { value: 'OR', label: 'Između grupa: ILI (OR)' },
  ];
  protected readonly withinGroupOptions: SelectOption[] = [
    { value: 'AND', label: 'Svi uslovi (AND)' },
    { value: 'OR', label: 'Bilo koji uslov (OR)' },
  ];
  protected readonly aggregationOptions: SelectOption[] = [
    { value: 'count', label: 'COUNT (Broj zapisa)' },
    { value: 'sum', label: 'SUM (Zbir)' },
    { value: 'avg', label: 'AVG (Prosjek)' },
    { value: 'min', label: 'MIN (Minimum)' },
    { value: 'max', label: 'MAX (Maksimum)' },
  ];
  protected readonly chartOptions: SelectOption[] = [
    { value: 'bar', label: 'Stubičasti (Bar)' },
    { value: 'pie', label: 'Kružni (Pie)' },
    { value: 'line', label: 'Linijski (Line)' },
    { value: 'none', label: 'Bez grafa' },
  ];

  protected readonly def = signal<ReportDefinition>(DEFAULT_DEFINITION);
  protected readonly result = signal<ReportResult | null>(null);
  protected readonly running = signal(false);
  protected readonly exporting = signal<string | null>(null);
  protected readonly saveOpen = signal(false);
  protected readonly tplName = signal('');
  protected readonly tplDesc = signal('');

  protected readonly meta = injectQuery(() => ({
    key: ['reports', 'meta'],
    fn: () => apiRequest<ReportMetaResp>('/reports/meta'),
  }));

  protected readonly entityFields = computed(() => REPORT_FIELD_WHITELIST[this.def().entity]);
  protected readonly fieldOptions = computed<SelectOption[]>(() =>
    this.entityFields().map((f) => ({ value: f.key, label: f.label }))
  );
  protected readonly groupableOptions = computed<SelectOption[]>(() =>
    this.entityFields()
      .filter((f) => f.groupable)
      .map((f) => ({ value: f.key, label: f.label }))
  );
  protected readonly chartKind = computed<'bar' | 'pie' | 'line'>(() => {
    const type = this.def().chartType;
    return type === 'pie' || type === 'line' ? type : 'bar';
  });

  constructor() {
    // Open a preset report via ?preset=<id>
    effect(() => {
      const presetId = this.preset();
      const meta = this.meta.data();
      if (!presetId || !meta) return;
      const found = meta.predefined.find((p) => p.id === presetId);
      if (found) untracked(() => this.loadAndRun(found.definition));
    });
  }

  protected asText(value: unknown): string {
    return value === null || value === undefined ? '' : String(value);
  }

  protected needsValue(op: ReportOperator): boolean {
    return !NO_VALUE_OPERATORS.includes(op);
  }

  protected patch(patch: Partial<ReportDefinition>): void {
    this.def.update((prev) => ({ ...prev, ...patch }));
  }

  protected loadAndRun(definition: ReportDefinition): void {
    this.def.set(definition);
    void this.run(definition);
  }

  protected async run(definition: ReportDefinition): Promise<void> {
    this.running.set(true);
    try {
      this.result.set(await apiRequest<ReportResult>('/reports/run', { method: 'POST', body: definition }));
    } catch (err) {
      this.toast.show(errorMessage(err, 'Greška pri pokretanju izvještaja.'), 'error');
    } finally {
      this.running.set(false);
    }
  }

  protected changeEntity(entity: ReportEntity): void {
    const defaultCols = REPORT_FIELD_WHITELIST[entity].slice(0, 5).map((f) => f.key);
    this.def.set({
      entity,
      columns: defaultCols,
      filterGroups: [{ logic: 'AND', conditions: [] }],
      groupLogic: 'AND',
      groupBy: null,
      aggregations: [],
      sortBy: defaultCols[0] ?? null,
      sortDir: 'asc',
      chartType: 'none',
      title: `Izvještaj — ${REPORT_ENTITY_LABELS[entity]}`,
    });
  }

  protected toggleColumn(key: string): void {
    this.def.update((prev) => {
      const exists = prev.columns.includes(key);
      if (exists && prev.columns.length === 1) return prev;
      return { ...prev, columns: exists ? prev.columns.filter((c) => c !== key) : [...prev.columns, key] };
    });
  }

  private mapGroups(fn: (groups: ReportFilterGroup[]) => ReportFilterGroup[]): void {
    this.def.update((prev) => ({ ...prev, filterGroups: fn(prev.filterGroups) }));
  }

  protected addGroup(): void {
    this.mapGroups((groups) => [...groups, { logic: 'OR', conditions: [] }]);
  }

  protected removeGroup(gIdx: number): void {
    this.mapGroups((groups) => groups.filter((_, i) => i !== gIdx));
  }

  protected updateGroup(gIdx: number, patch: Partial<ReportFilterGroup>): void {
    this.mapGroups((groups) => groups.map((g, i) => (i === gIdx ? { ...g, ...patch } : g)));
  }

  protected addCondition(gIdx: number): void {
    const field = this.entityFields()[0]?.key ?? 'fullName';
    this.mapGroups((groups) =>
      groups.map((g, i) =>
        i === gIdx ? { ...g, conditions: [...g.conditions, { field, operator: 'eq' as ReportOperator, value: '' }] } : g
      )
    );
  }

  protected updateCondition(gIdx: number, cIdx: number, patch: Partial<ReportCondition>): void {
    this.mapGroups((groups) =>
      groups.map((g, i) =>
        i === gIdx ? { ...g, conditions: g.conditions.map((c, j) => (j === cIdx ? { ...c, ...patch } : c)) } : g
      )
    );
  }

  protected removeCondition(gIdx: number, cIdx: number): void {
    this.mapGroups((groups) =>
      groups.map((g, i) => (i === gIdx ? { ...g, conditions: g.conditions.filter((_, j) => j !== cIdx) } : g))
    );
  }

  protected changeGroupBy(value: string): void {
    const groupBy = value || null;
    this.def.update((prev) => ({
      ...prev,
      groupBy,
      aggregations: groupBy
        ? prev.aggregations.length > 0
          ? prev.aggregations
          : [{ field: groupBy, op: 'count', label: 'Ukupno' }]
        : [],
      chartType: groupBy && prev.chartType === 'none' ? 'bar' : prev.chartType,
    }));
  }

  protected changeAggregationOp(op: ReportAggregation): void {
    this.def.update((prev) => ({
      ...prev,
      aggregations: [{ field: prev.aggregations[0]?.field ?? prev.groupBy ?? 'fullName', op }],
    }));
  }

  protected changeAggregationField(field: string): void {
    this.def.update((prev) => ({
      ...prev,
      aggregations: [{ field, op: prev.aggregations[0]?.op ?? 'count' }],
    }));
  }

  protected async exportAs(format: 'xlsx' | 'pdf' | 'csv'): Promise<void> {
    this.exporting.set(format);
    try {
      await apiDownload(`/reports/export/${format}`, this.def(), `scout-base-izvjestaj.${format}`);
      this.toast.show(`Izvještaj preuzet u .${format.toUpperCase()} formatu.`, 'success', 'EKSPORTOVANO');
    } catch (err) {
      this.toast.show(errorMessage(err, 'Greška pri eksportu.'), 'error');
    } finally {
      this.exporting.set(null);
    }
  }

  protected print(): void {
    window.print();
  }

  protected async saveTemplate(): Promise<void> {
    const name = this.tplName().trim();
    if (!name) return;
    try {
      await apiRequest('/reports/templates', {
        method: 'POST',
        body: { name, description: this.tplDesc().trim() || null, definition: this.def() },
      });
      this.toast.show(`Šablon "${name}" je sačuvan.`, 'success');
      this.saveOpen.set(false);
      this.tplName.set('');
      this.tplDesc.set('');
      await this.queryClient.invalidate(['reports', 'meta']);
    } catch (err) {
      this.toast.show(errorMessage(err, 'Greška pri spremanju šablona.'), 'error');
    }
  }

  protected async deleteTemplate(id: string): Promise<void> {
    await apiRequest(`/reports/templates/${id}`, { method: 'DELETE' });
    await this.queryClient.invalidate(['reports', 'meta']);
  }

  protected formatCell(val: CellValue, type: string): string {
    if (val === null || val === undefined || val === '') return '—';
    if (typeof val === 'boolean') return val ? 'Da' : 'Ne';
    if (type === 'date' && typeof val === 'string') return formatDateBs(val);
    return String(val);
  }
}

export type { ReportChartType };
