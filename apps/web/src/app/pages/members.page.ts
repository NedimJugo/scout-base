import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import {
  FEE_STATUS_LABELS,
  formatDateBs,
  GENDER_LABELS,
  SCOUT_CATEGORIES,
  type FeeStatus,
} from '@scout-base/shared';
import { apiRequest, errorMessage, todayIso } from '../core/api';
import { AuthService } from '../core/auth.service';
import { injectCatalogs, type SelectOption } from '../core/catalogs';
import { QueryClient, injectQuery } from '../core/query';
import { ToastService } from '../core/toast.service';
import { MemberFormModalComponent } from '../members/member-form-modal';
import { ButtonComponent } from '../shared/ui/button';
import { CardComponent } from '../shared/ui/card';
import {
  DataTableComponent,
  TableCellDirective,
  TableHeaderCellDirective,
  type TableColumn,
} from '../shared/ui/data-table';
import { EmptyStateComponent } from '../shared/ui/empty-state';
import { InputComponent, SelectComponent } from '../shared/ui/form-controls';
import { IconComponent, Icons } from '../shared/ui/icon';
import { ModalComponent } from '../shared/ui/modal';
import { TableSkeletonComponent } from '../shared/ui/skeleton';
import { UnitChipComponent } from '../shared/ui/unit-chip';

interface MemberRow {
  id: string;
  firstName: string;
  lastName: string;
  fullName: string;
  nickname: string | null;
  gender: 'MALE' | 'FEMALE' | 'OTHER';
  dateOfBirth: string | null;
  joinDate: string | null;
  ageYears: number | null;
  ageText: string;
  categoryCode: string;
  categoryLabel: string;
  unit: { id: string; name: string; color: string; icon: string } | null;
  phoneDisplay: string;
  active: boolean;
  guardians: Array<{ fullName: string; phoneDisplay: string }>;
  currentRoles: Array<{ id: string; name: string }>;
  feeStatus: FeeStatus;
  counts: { participations: number; skills: number; progressions: number; awards: number };
}

interface MembersResponse {
  items: MemberRow[];
  pagination: { page: number; pageSize: number; total: number; totalPages: number };
}

interface ActivityListResp {
  items: Array<{ id: string; name: string; startDate: string | null }>;
}

type BulkAction = 'UNIT' | 'ACTIVITY' | 'SKILL' | 'FEE';

const COLUMNS: TableColumn[] = [
  { id: 'select', header: '', hideable: false },
  { id: 'fullName', header: 'Član', sortable: true, hideable: false },
  { id: 'unit', header: 'Vod', sortable: true },
  { id: 'category', header: 'Kategorija' },
  { id: 'ageYears', header: 'Starost', sortable: true },
  { id: 'gender', header: 'Spol' },
  { id: 'phone', header: 'Kontakt' },
  { id: 'joinDate', header: 'Učlanjen/a', sortable: true },
  { id: 'feeStatus', header: 'Članarina' },
  { id: 'active', header: 'Status', sortable: true },
];

const BULK_TITLES: Record<BulkAction, string> = {
  UNIT: 'Masovna promjena voda',
  ACTIVITY: 'Dodavanje na aktivnost',
  SKILL: 'Masovna dodjela vještarstva',
  FEE: 'Masovna evidencija uplate članarine',
};

@Component({
  selector: 'app-members-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    RouterLink,
    ButtonComponent,
    CardComponent,
    DataTableComponent,
    TableCellDirective,
    TableHeaderCellDirective,
    EmptyStateComponent,
    InputComponent,
    SelectComponent,
    IconComponent,
    ModalComponent,
    TableSkeletonComponent,
    UnitChipComponent,
    MemberFormModalComponent,
  ],
  template: `
    <div class="space-y-5">
      <div class="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p class="font-mono text-[11px] uppercase tracking-widest text-olive">Poglavlje 02</p>
          <h1 class="font-display text-2xl font-bold text-ink">Evidencija članova</h1>
          <p class="text-sm text-ink-muted">Pregled, filtriranje, masovne radnje i otvaranje izviđačke knjižice svakog člana.</p>
        </div>
        @if (auth.canEdit()) {
          <button appButton variant="accent" (click)="createOpen.set(true)">
            <app-icon [img]="icons.Plus" class="h-4 w-4" />
            Novi član
          </button>
        }
      </div>

      <!-- Search and filters -->
      <app-card padding="sm" class="space-y-3">
        <div class="flex flex-wrap items-center gap-2.5">
          <div class="relative min-w-[220px] flex-1">
            <app-icon [img]="icons.Search" class="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-ink-muted" />
            <input
              type="text"
              [value]="search()"
              (input)="setFilter(search, $any($event.target).value)"
              placeholder="Pretraži po imenu, prezimenu, nadimku ili telefonu..."
              class="w-full rounded-journal border border-border bg-paper py-2 pl-9 pr-3 text-sm text-ink placeholder:text-ink-muted focus:border-forest"
            />
          </div>
          <app-select [ngModel]="activeFilter()" (ngModelChange)="setFilter(activeFilter, $event)" [options]="activeOptions" />
          @if (auth.user()?.role !== 'UNIT_LEADER') {
            <app-select
              [ngModel]="unitId()"
              (ngModelChange)="setFilter(unitId, $event)"
              placeholder="Svi vodovi"
              [options]="unitFilterOptions()"
            />
          }
          <button appButton variant="secondary" (click)="showFilters.set(!showFilters())">
            <app-icon [img]="icons.Filter" class="h-4 w-4" />
            Dodatni filteri
          </button>
        </div>

        @if (showFilters()) {
          <div class="grid gap-3 border-t border-border pt-3 sm:grid-cols-2 lg:grid-cols-5">
            <app-select
              label="Kategorija"
              [ngModel]="category()"
              (ngModelChange)="setFilter(category, $event)"
              placeholder="Sve kategorije"
              [options]="categoryOptions"
            />
            <app-select
              label="Spol"
              [ngModel]="gender()"
              (ngModelChange)="setFilter(gender, $event)"
              placeholder="Svi spolovi"
              [options]="genderOptions"
            />
            <app-select
              label="Trenutna funkcija"
              [ngModel]="roleId()"
              (ngModelChange)="setFilter(roleId, $event)"
              placeholder="Sve funkcije"
              [options]="roleOptions()"
            />
            <app-input
              label="Godište (npr. 2011)"
              [ngModel]="birthYear()"
              (ngModelChange)="setFilter(birthYear, $event)"
              placeholder="GGGG"
            />
            <app-select
              label="Članarina (tekuća god.)"
              [ngModel]="feeStatus()"
              (ngModelChange)="setFilter(feeStatus, $event)"
              placeholder="Svi statusi"
              [options]="feeOptions"
            />
          </div>
        }
      </app-card>

      <!-- Bulk actions bar -->
      @if (selectedIds().length > 0) {
        <div class="flex flex-wrap items-center justify-between gap-3 rounded-journal border border-forest bg-forest px-4 py-2.5 text-[#F4EFE4]">
          <span class="text-sm font-medium tabular-nums">Označeno članova: <strong>{{ selectedIds().length }}</strong></span>
          <div class="flex flex-wrap gap-2">
            @if (auth.canEdit()) {
              <button appButton size="sm" variant="secondary" (click)="openBulk('ACTIVITY')">
                <app-icon [img]="icons.Tent" class="h-3.5 w-3.5" /> Dodaj na aktivnost
              </button>
              <button appButton size="sm" variant="secondary" (click)="openBulk('SKILL')">
                <app-icon [img]="icons.Award" class="h-3.5 w-3.5" /> Dodijeli vještarstvo
              </button>
              @if (auth.user()?.role !== 'UNIT_LEADER') {
                <button appButton size="sm" variant="secondary" (click)="openBulk('UNIT')">
                  <app-icon [img]="icons.Users" class="h-3.5 w-3.5" /> Promijeni vod
                </button>
              }
              <button appButton size="sm" variant="secondary" (click)="openBulk('FEE')">
                <app-icon [img]="icons.Coins" class="h-3.5 w-3.5" /> Označi uplatu
              </button>
            }
            <button appButton size="sm" variant="accent" (click)="exportSelectedCsv()">
              <app-icon [img]="icons.Download" class="h-3.5 w-3.5" /> Export CSV
            </button>
          </div>
        </div>
      }

      <!-- Table -->
      @if (members.isLoading()) {
        <app-table-skeleton [rows]="8" [cols]="7" />
      } @else {
        <app-data-table
          [data]="rows()"
          [columns]="columns"
          [sortBy]="sortBy()"
          [sortDir]="sortDir()"
          [sortable]="true"
          (sortChange)="handleSort($event)"
          [enableColumnPicker]="true"
          [initiallyHidden]="['gender', 'joinDate']"
          [pagination]="pagination()"
          (pageChange)="page.set($event)"
        >
          <app-empty-state
            tableEmpty
            illustration="backpack"
            heading="Nema pronađenih članova"
            description="Pokušajte izmijeniti filtere ili upišite novog člana u evidenciju odreda."
          >
            @if (auth.canEdit()) {
              <button emptyAction appButton variant="accent" (click)="createOpen.set(true)">
                <app-icon [img]="icons.Plus" class="h-4 w-4" /> Novi član
              </button>
            }
          </app-empty-state>

          <ng-template appHeaderCell="select">
            <input
              type="checkbox"
              aria-label="Označi sve na stranici"
              [checked]="allSelected()"
              (change)="toggleSelectAll()"
              class="accent-forest"
            />
          </ng-template>

          <ng-template appCell="select" let-row>
            <input
              type="checkbox"
              [attr.aria-label]="'Označi ' + asRow(row).fullName"
              [checked]="selectedIds().includes(asRow(row).id)"
              (change)="toggleSelect(asRow(row).id)"
              class="accent-forest"
            />
          </ng-template>

          <ng-template appCell="fullName" let-row>
            @let m = asRow(row);
            <div>
              <a [routerLink]="['/members', m.id]" class="font-semibold text-ink hover:text-rust hover:underline">{{ m.fullName }}</a>
              @if (m.nickname) {
                <span class="ml-1.5 text-xs text-ink-muted">"{{ m.nickname }}"</span>
              }
              @if (m.currentRoles.length > 0) {
                <div class="mt-0.5 flex flex-wrap gap-1">
                  @for (r of m.currentRoles; track r.id) {
                    <span class="rounded-sm bg-olive/15 px-1.5 py-0.5 text-[10px] font-semibold text-forest">{{ r.name }}</span>
                  }
                </div>
              }
            </div>
          </ng-template>

          <ng-template appCell="unit" let-row>
            <app-unit-chip [name]="asRow(row).unit?.name" [color]="asRow(row).unit?.color" [icon]="asRow(row).unit?.icon" />
          </ng-template>

          <ng-template appCell="category" let-row>
            <span class="text-xs font-medium text-ink">{{ asRow(row).categoryLabel }}</span>
          </ng-template>

          <ng-template appCell="ageYears" let-row>
            @let m = asRow(row);
            <div>
              <span class="text-xs font-medium tabular-nums text-ink">{{ m.ageText }}</span>
              @if (m.dateOfBirth) {
                <p class="font-mono text-[11px] tabular-nums text-ink-muted">{{ formatDate(m.dateOfBirth) }}</p>
              }
            </div>
          </ng-template>

          <ng-template appCell="gender" let-row>
            <span class="text-xs text-ink-muted">{{ genderLabels[asRow(row).gender] }}</span>
          </ng-template>

          <ng-template appCell="phone" let-row>
            @let m = asRow(row);
            <div class="text-xs tabular-nums">
              <p class="font-mono text-ink">{{ m.phoneDisplay }}</p>
              @if (auth.canViewContacts() && m.guardians[0]) {
                <p class="text-[11px] text-ink-muted">Rod.: {{ m.guardians[0].fullName }} ({{ m.guardians[0].phoneDisplay }})</p>
              }
            </div>
          </ng-template>

          <ng-template appCell="joinDate" let-row>
            <span class="font-mono text-xs tabular-nums text-ink-muted">{{ formatDate(asRow(row).joinDate) }}</span>
          </ng-template>

          <ng-template appCell="feeStatus" let-row>
            <span [class]="'inline-block rounded-sm px-2 py-0.5 text-[11px] font-semibold ' + feeClass(asRow(row).feeStatus)">
              {{ feeLabels[asRow(row).feeStatus] }}
            </span>
          </ng-template>

          <ng-template appCell="active" let-row>
            <span
              [class]="
                'inline-block rounded-sm border px-2 py-0.5 text-[11px] font-semibold ' +
                (asRow(row).active ? 'border-success/30 bg-[var(--color-success-bg)] text-success' : 'border-border bg-paper text-ink-muted')
              "
            >
              {{ asRow(row).active ? 'Aktivan' : 'Neaktivan' }}
            </span>
          </ng-template>
        </app-data-table>
      }

      <app-member-form-modal [open]="createOpen()" (closed)="createOpen.set(false)" (saved)="refreshMembers()" />

      <!-- Bulk actions -->
      <app-modal
        [open]="bulkModal() !== null"
        (closed)="bulkModal.set(null)"
        [heading]="bulkTitle()"
        [subtitle]="'Primijenit će se na ' + selectedIds().length + ' označenih članova.'"
        size="sm"
      >
        <div class="space-y-4">
          @switch (bulkModal()) {
            @case ('UNIT') {
              <app-select label="Novi vod" [(ngModel)]="bulkUnitId" placeholder="Bez voda (Brđani)" [options]="unitOptions()" />
            }
            @case ('ACTIVITY') {
              <app-select
                label="Odaberi aktivnost"
                [(ngModel)]="bulkActivityId"
                placeholder="Odaberite aktivnost..."
                [options]="activityOptions()"
              />
            }
            @case ('SKILL') {
              <app-select label="Vještarstvo" [(ngModel)]="bulkSkillId" placeholder="Odaberite vještarstvo..." [options]="skillOptions()" />
              <app-input label="Datum sticanja" type="date" [(ngModel)]="bulkDate" />
            }
            @case ('FEE') {
              <app-input label="Iznos (KM)" type="number" [(ngModel)]="bulkFeeAmount" />
              <app-input label="Datum uplate" type="date" [(ngModel)]="bulkDate" />
            }
          }
          <div class="flex justify-end gap-2 pt-2">
            <button appButton variant="secondary" (click)="bulkModal.set(null)">Otkaži</button>
            <button appButton variant="accent" (click)="handleBulkSubmit()">Potvrdi radnju</button>
          </div>
        </div>
      </app-modal>
    </div>
  `,
})
export class MembersPage {
  protected readonly auth = inject(AuthService);
  private readonly toast = inject(ToastService);
  private readonly queryClient = inject(QueryClient);
  protected readonly catalogs = injectCatalogs();

  protected readonly icons = Icons;
  protected readonly columns = COLUMNS;
  protected readonly formatDate = formatDateBs;
  protected readonly genderLabels = GENDER_LABELS;
  protected readonly feeLabels = FEE_STATUS_LABELS;

  protected readonly activeOptions: SelectOption[] = [
    { value: 'true', label: 'Samo aktivni' },
    { value: 'false', label: 'Samo neaktivni' },
    { value: '', label: 'Svi članovi' },
  ];
  protected readonly categoryOptions: SelectOption[] = Object.values(SCOUT_CATEGORIES)
    .filter((c) => c.code !== 'NEPOZNATO')
    .map((c) => ({ value: c.code, label: c.label }));
  protected readonly genderOptions: SelectOption[] = [
    { value: 'FEMALE', label: 'Ženski' },
    { value: 'MALE', label: 'Muški' },
  ];
  protected readonly feeOptions: SelectOption[] = [
    { value: 'PAID', label: 'Plaćeno' },
    { value: 'PARTIAL', label: 'Djelimično' },
    { value: 'UNPAID', label: 'Neplaćeno' },
  ];

  // Filters and sorting
  protected readonly search = signal('');
  protected readonly unitId = signal('');
  protected readonly category = signal('');
  protected readonly activeFilter = signal('true');
  protected readonly gender = signal('');
  protected readonly roleId = signal('');
  protected readonly birthYear = signal('');
  protected readonly feeStatus = signal('');
  protected readonly sortBy = signal('fullName');
  protected readonly sortDir = signal<'asc' | 'desc'>('asc');
  protected readonly page = signal(1);
  protected readonly showFilters = signal(false);

  // Selection and bulk actions
  protected readonly selectedIds = signal<string[]>([]);
  protected readonly createOpen = signal(false);
  protected readonly bulkModal = signal<BulkAction | null>(null);
  protected readonly bulkUnitId = signal('');
  protected readonly bulkActivityId = signal('');
  protected readonly bulkSkillId = signal('');
  protected readonly bulkDate = signal(todayIso());
  protected readonly bulkFeeAmount = signal('30');

  private readonly queryString = computed(() => {
    const params = new URLSearchParams();
    if (this.search().trim()) params.set('search', this.search().trim());
    if (this.unitId()) params.set('unitId', this.unitId());
    if (this.category()) params.set('category', this.category());
    if (this.activeFilter()) params.set('active', this.activeFilter());
    if (this.gender()) params.set('gender', this.gender());
    if (this.roleId()) params.set('roleId', this.roleId());
    if (this.birthYear()) params.set('birthYear', this.birthYear());
    if (this.feeStatus()) params.set('feeStatus', this.feeStatus());
    params.set('sortBy', this.sortBy());
    params.set('sortDir', this.sortDir());
    params.set('page', String(this.page()));
    params.set('pageSize', '25');
    return params.toString();
  });

  protected readonly members = injectQuery(() => {
    const qs = this.queryString();
    return {
      key: ['members', qs],
      fn: () => apiRequest<MembersResponse>(`/members?${qs}`),
    };
  });

  private readonly activities = injectQuery(() => ({
    key: ['activities', 'simple'],
    fn: () => apiRequest<ActivityListResp>('/activities'),
    enabled: this.bulkModal() === 'ACTIVITY',
  }));

  protected readonly rows = computed(() => this.members.data()?.items ?? []);
  protected readonly pagination = computed(() => {
    const p = this.members.data()?.pagination;
    return p ? { page: p.page, totalPages: p.totalPages, total: p.total } : null;
  });
  protected readonly allSelected = computed(() => {
    const rows = this.rows();
    return rows.length > 0 && rows.every((m) => this.selectedIds().includes(m.id));
  });

  protected readonly unitOptions = computed<SelectOption[]>(() =>
    (this.catalogs.data()?.units ?? []).map((u) => ({ value: u.id, label: u.name }))
  );
  protected readonly unitFilterOptions = computed<SelectOption[]>(() => [
    ...this.unitOptions(),
    { value: 'NONE', label: 'Bez voda (Brđani)' },
  ]);
  protected readonly roleOptions = computed<SelectOption[]>(() =>
    (this.catalogs.data()?.roles ?? []).map((r) => ({ value: r.id, label: r.name }))
  );
  protected readonly skillOptions = computed<SelectOption[]>(() =>
    (this.catalogs.data()?.skills ?? []).map((s) => ({ value: s.id, label: s.name }))
  );
  protected readonly activityOptions = computed<SelectOption[]>(() =>
    (this.activities.data()?.items ?? []).map((a) => ({
      value: a.id,
      label: `${a.name} (${formatDateBs(a.startDate)})`,
    }))
  );
  protected readonly bulkTitle = computed(() => {
    const action = this.bulkModal();
    return action ? BULK_TITLES[action] : '';
  });

  protected asRow(row: unknown): MemberRow {
    return row as MemberRow;
  }

  protected setFilter(target: { set(value: string): void }, value: string): void {
    target.set(value ?? '');
    this.page.set(1);
  }

  protected feeClass(status: FeeStatus): string {
    return status === 'PAID'
      ? 'bg-[var(--color-success-bg)] text-success'
      : status === 'PARTIAL'
        ? 'bg-[var(--color-warning-bg)] text-warning'
        : 'bg-[var(--color-danger-bg)] text-danger';
  }

  protected toggleSelect(id: string): void {
    this.selectedIds.update((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  protected toggleSelectAll(): void {
    this.selectedIds.set(this.allSelected() ? [] : this.rows().map((m) => m.id));
  }

  protected handleSort(column: string): void {
    if (this.sortBy() === column) {
      this.sortDir.update((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      this.sortBy.set(column);
      this.sortDir.set('asc');
    }
    this.page.set(1);
  }

  protected openBulk(action: BulkAction): void {
    this.bulkModal.set(action);
  }

  protected refreshMembers(): void {
    void this.queryClient.invalidate(['members']);
  }

  protected async handleBulkSubmit(): Promise<void> {
    const memberIds = this.selectedIds();
    const count = memberIds.length;
    const action = this.bulkModal();
    try {
      if (action === 'UNIT') {
        await apiRequest('/members/bulk', {
          method: 'POST',
          body: { action: 'CHANGE_UNIT', memberIds, unitId: this.bulkUnitId() || null },
        });
        this.toast.show(`Vod je promijenjen za ${count} članova.`, 'success');
      } else if (action === 'ACTIVITY' && this.bulkActivityId()) {
        await apiRequest('/members/bulk', {
          method: 'POST',
          body: { action: 'ADD_TO_ACTIVITY', memberIds, activityId: this.bulkActivityId(), role: 'PARTICIPANT' },
        });
        this.toast.show(`${count} članova dodano na aktivnost.`, 'success');
      } else if (action === 'SKILL' && this.bulkSkillId()) {
        await apiRequest('/members/bulk', {
          method: 'POST',
          body: { action: 'ASSIGN_SKILL', memberIds, skillId: this.bulkSkillId(), achievedDate: this.bulkDate() },
        });
        this.toast.show(`Vještarstvo dodijeljeno za ${count} članova.`, 'success', 'NAŠIVENO');
      } else if (action === 'FEE') {
        await apiRequest('/members/bulk', {
          method: 'POST',
          body: {
            action: 'MARK_FEE_PAID',
            memberIds,
            year: new Date().getUTCFullYear(),
            amount: Number(this.bulkFeeAmount()) || 30,
            paymentDate: this.bulkDate(),
            paymentMethod: 'CASH',
          },
        });
        this.toast.show(`Članarina označena kao plaćena za ${count} članova.`, 'success');
      }
      this.bulkModal.set(null);
      this.selectedIds.set([]);
      await this.queryClient.invalidate(['members']);
    } catch (err) {
      this.toast.show(errorMessage(err, 'Greška pri masovnoj akciji.'), 'error');
    }
  }

  protected exportSelectedCsv(): void {
    const selected = this.rows().filter((m) => this.selectedIds().includes(m.id));
    const rows = [
      ['Ime i prezime', 'Vod', 'Kategorija', 'Starost', 'Telefon', 'Aktivan'],
      ...selected.map((m) => [
        m.fullName,
        m.unit?.name ?? 'Bez voda',
        m.categoryLabel,
        m.ageText,
        m.phoneDisplay,
        m.active ? 'Da' : 'Ne',
      ]),
    ];
    const csv = '﻿' + rows.map((r) => r.map((c) => `"${c}"`).join(',')).join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'odabrani-clanovi.csv';
    a.click();
    URL.revokeObjectURL(url);
  }
}
