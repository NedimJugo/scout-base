import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import {
  FEE_STATUS_LABELS,
  formatDateBs,
  PAYMENT_METHOD_LABELS,
  type FeeStatus,
  type PaymentMethod,
} from '@scout-base/shared';
import { apiRequest, errorMessage, todayIso } from '../core/api';
import { AuthService } from '../core/auth.service';
import { injectCatalogs, labelOptions, type SelectOption } from '../core/catalogs';
import { QueryClient, injectQuery } from '../core/query';
import { ToastService } from '../core/toast.service';
import { ButtonComponent } from '../shared/ui/button';
import { CardComponent } from '../shared/ui/card';
import { InputComponent, SelectComponent } from '../shared/ui/form-controls';
import { IconComponent, Icons } from '../shared/ui/icon';
import { ModalComponent } from '../shared/ui/modal';
import { TableSkeletonComponent } from '../shared/ui/skeleton';
import { UnitChipComponent } from '../shared/ui/unit-chip';

interface FeeRow {
  memberId: string;
  fullName: string;
  unit: { id: string; name: string; color: string; icon: string } | null;
  year: number;
  amount: number;
  paidAmount: number;
  status: FeeStatus;
  paymentDate: string | null;
  paymentMethod: PaymentMethod | null;
  notes: string | null;
}

interface FeesResponse {
  summary: {
    year: number;
    totalMembers: number;
    paidCount: number;
    partialCount: number;
    unpaidCount: number;
    totalExpected: number;
    totalCollected: number;
  };
  items: FeeRow[];
}

const SUMMARY_LABEL = 'text-xs font-semibold uppercase text-ink-muted';
const SUMMARY_VALUE = 'mt-1 font-display text-2xl font-bold tabular-nums';
const TH = 'px-4 py-2.5';

@Component({
  selector: 'app-fees-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    RouterLink,
    ButtonComponent,
    CardComponent,
    InputComponent,
    SelectComponent,
    IconComponent,
    ModalComponent,
    TableSkeletonComponent,
    UnitChipComponent,
  ],
  template: `
    <div class="space-y-5">
      <div class="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p class="font-mono text-[11px] uppercase tracking-widest text-olive">Poglavlje 05</p>
          <h1 class="font-display text-2xl font-bold text-ink">Evidencija članarina</h1>
          <p class="text-sm text-ink-muted">Pregled uplata i dugovanja po godinama za sve aktivne članove odreda.</p>
        </div>
        <div class="flex flex-wrap gap-2">
          <app-select [(ngModel)]="year" [options]="yearOptions" />
          @if (auth.user()?.role !== 'UNIT_LEADER') {
            <app-select [(ngModel)]="unitId" placeholder="Svi vodovi" [options]="unitOptions()" />
          }
          <app-select [(ngModel)]="statusFilter" placeholder="Svi statusi" [options]="statusOptions" />
        </div>
      </div>

      @if (fees.data(); as data) {
        <div class="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <app-card class="border-l-4 border-l-success">
            <p class="${SUMMARY_LABEL}">Plaćeno</p>
            <p class="${SUMMARY_VALUE} text-success">{{ data.summary.paidCount }}</p>
          </app-card>
          <app-card class="border-l-4 border-l-warning">
            <p class="${SUMMARY_LABEL}">Djelimično</p>
            <p class="${SUMMARY_VALUE} text-warning">{{ data.summary.partialCount }}</p>
          </app-card>
          <app-card class="border-l-4 border-l-danger">
            <p class="${SUMMARY_LABEL}">Duguje (neplaćeno)</p>
            <p class="${SUMMARY_VALUE} text-danger">{{ data.summary.unpaidCount }}</p>
          </app-card>
          <app-card class="border-l-4 border-l-forest">
            <p class="${SUMMARY_LABEL}">Ukupno uplaćeno</p>
            <p class="${SUMMARY_VALUE} text-ink">{{ data.summary.totalCollected.toFixed(2) }} KM</p>
            <p class="text-xs text-ink-muted tabular-nums">od očekivanih {{ data.summary.totalExpected.toFixed(2) }} KM</p>
          </app-card>
        </div>
      }

      @if (fees.isLoading()) {
        <app-table-skeleton [rows]="8" [cols]="6" />
      } @else {
        <app-card padding="none" class="overflow-x-auto">
          <table class="w-full text-left text-sm">
            <thead class="border-b border-border bg-paper text-xs uppercase text-ink-muted">
              <tr>
                <th class="${TH}">Član</th>
                <th class="${TH}">Vod</th>
                <th class="${TH}">Uplaćeno / Iznos</th>
                <th class="${TH}">Status</th>
                <th class="${TH}">Datum uplate</th>
                <th class="${TH} text-right">Akcija</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-border">
              @for (row of fees.data()?.items ?? []; track row.memberId) {
                <tr class="hover:bg-surface-hover/70">
                  <td class="px-4 py-2.5 font-semibold">
                    <a [routerLink]="['/members', row.memberId]" class="hover:text-rust">{{ row.fullName }}</a>
                  </td>
                  <td class="px-4 py-2.5">
                    <app-unit-chip [name]="row.unit?.name" [color]="row.unit?.color" [icon]="row.unit?.icon" />
                  </td>
                  <td class="px-4 py-2.5 font-mono text-xs tabular-nums">{{ row.paidAmount.toFixed(2) }} / {{ row.amount.toFixed(2) }} KM</td>
                  <td class="px-4 py-2.5">
                    <span [class]="'inline-block rounded-sm px-2 py-0.5 text-[11px] font-semibold ' + statusClass(row.status)">
                      {{ statusLabels[row.status] }}
                    </span>
                  </td>
                  <td class="px-4 py-2.5 font-mono text-xs tabular-nums text-ink-muted">{{ formatDate(row.paymentDate) }}</td>
                  <td class="px-4 py-2.5 text-right">
                    @if (auth.canEdit()) {
                      <button appButton size="sm" variant="secondary" (click)="openEdit(row)">
                        <app-icon [img]="icons.Coins" class="h-3.5 w-3.5" />
                        {{ row.status === 'PAID' ? 'Izmijeni' : 'Evidentiraj uplatu' }}
                      </button>
                    }
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </app-card>
      }

      <app-modal
        [open]="editing() !== null"
        (closed)="editing.set(null)"
        [heading]="'Članarina ' + year() + '. — ' + (editing()?.fullName ?? '')"
        size="sm"
      >
        <div class="space-y-4">
          <app-select label="Status" [(ngModel)]="editStatus" [options]="statusEditOptions" />
          <div class="grid grid-cols-2 gap-3">
            <app-input label="Godišnji iznos (KM)" type="number" [(ngModel)]="editAmount" />
            @if (editStatus() === 'PARTIAL') {
              <app-input label="Uplaćeno (KM)" type="number" [(ngModel)]="editPaid" />
            }
          </div>
          @if (editStatus() !== 'UNPAID') {
            <div class="grid grid-cols-2 gap-3">
              <app-input label="Datum uplate" type="date" [(ngModel)]="editDate" />
              <app-select label="Način plaćanja" [(ngModel)]="editMethod" [options]="methodOptions" />
            </div>
          }
          <div class="flex justify-end gap-2 pt-2">
            <button appButton variant="secondary" (click)="editing.set(null)">Odustani</button>
            <button appButton variant="accent" (click)="save()">
              <app-icon [img]="icons.Check" class="h-4 w-4" /> Sačuvaj
            </button>
          </div>
        </div>
      </app-modal>
    </div>
  `,
})
export class FeesPage {
  protected readonly auth = inject(AuthService);
  private readonly toast = inject(ToastService);
  private readonly queryClient = inject(QueryClient);
  protected readonly catalogs = injectCatalogs();

  protected readonly icons = Icons;
  protected readonly formatDate = formatDateBs;
  protected readonly statusLabels = FEE_STATUS_LABELS;
  protected readonly statusEditOptions = labelOptions(FEE_STATUS_LABELS);
  protected readonly methodOptions = labelOptions(PAYMENT_METHOD_LABELS);
  protected readonly statusOptions: SelectOption[] = [
    { value: 'PAID', label: 'Plaćeno' },
    { value: 'PARTIAL', label: 'Djelimično' },
    { value: 'UNPAID', label: 'Neplaćeno' },
  ];

  private readonly currentYear = new Date().getUTCFullYear();
  protected readonly yearOptions: SelectOption[] = [
    this.currentYear + 1,
    this.currentYear,
    this.currentYear - 1,
    this.currentYear - 2,
  ].map((y) => ({ value: String(y), label: `${y}. godina` }));

  protected readonly year = signal(String(this.currentYear));
  protected readonly unitId = signal('');
  protected readonly statusFilter = signal('');

  protected readonly editing = signal<FeeRow | null>(null);
  protected readonly editAmount = signal('30');
  protected readonly editPaid = signal('30');
  protected readonly editStatus = signal<FeeStatus>('PAID');
  protected readonly editDate = signal(todayIso());
  protected readonly editMethod = signal<PaymentMethod>('CASH');

  private readonly queryString = computed(() => {
    const params = new URLSearchParams({ year: this.year() });
    if (this.unitId()) params.set('unitId', this.unitId());
    if (this.statusFilter()) params.set('status', this.statusFilter());
    return params.toString();
  });

  protected readonly fees = injectQuery(() => {
    const qs = this.queryString();
    return { key: ['fees', qs], fn: () => apiRequest<FeesResponse>(`/fees?${qs}`) };
  });

  protected readonly unitOptions = computed<SelectOption[]>(() =>
    (this.catalogs.data()?.units ?? []).map((u) => ({ value: u.id, label: u.name }))
  );

  protected statusClass(status: FeeStatus): string {
    return status === 'PAID'
      ? 'bg-[var(--color-success-bg)] text-success'
      : status === 'PARTIAL'
        ? 'bg-[var(--color-warning-bg)] text-warning'
        : 'bg-[var(--color-danger-bg)] text-danger';
  }

  protected openEdit(row: FeeRow): void {
    this.editing.set(row);
    this.editAmount.set(String(row.amount || 30));
    this.editPaid.set(String(row.paidAmount || row.amount || 30));
    this.editStatus.set(row.status === 'UNPAID' ? 'PAID' : row.status);
    this.editDate.set(row.paymentDate || todayIso());
    this.editMethod.set(row.paymentMethod || 'CASH');
  }

  protected async save(): Promise<void> {
    const row = this.editing();
    if (!row) return;
    const status = this.editStatus();
    const amount = Number(this.editAmount());
    try {
      await apiRequest('/fees', {
        method: 'POST',
        body: {
          memberId: row.memberId,
          year: Number(this.year()),
          amount,
          paidAmount: status === 'PAID' ? amount : status === 'UNPAID' ? 0 : Number(this.editPaid()),
          status,
          paymentDate: status === 'UNPAID' ? null : this.editDate(),
          paymentMethod: status === 'UNPAID' ? null : this.editMethod(),
        },
      });
      this.toast.show(`Članarina za ${row.fullName} (${this.year()}.) je sačuvana.`, 'success');
      this.editing.set(null);
      await this.queryClient.invalidate(['fees']);
    } catch (err) {
      this.toast.show(errorMessage(err, 'Greška pri spremanju članarine.'), 'error');
    }
  }
}
