import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { formatDateBs } from '@scout-base/shared';
import { ApiError, apiRequest, todayIso } from '../core/api';
import { AuthService } from '../core/auth.service';
import { injectCatalogs, type SelectOption } from '../core/catalogs';
import { QueryClient, injectQuery } from '../core/query';
import { ToastService } from '../core/toast.service';
import { ButtonComponent } from '../shared/ui/button';
import { CardComponent, CardHeaderComponent } from '../shared/ui/card';
import { InputComponent, SelectComponent } from '../shared/ui/form-controls';
import { IconComponent, Icons, type IconData } from '../shared/ui/icon';
import { ModalComponent } from '../shared/ui/modal';
import { SkeletonComponent } from '../shared/ui/skeleton';
import { UnitChipComponent } from '../shared/ui/unit-chip';

type TabKey = 'skills' | 'progression' | 'awards' | 'roles';
type UnitRef = { name: string; color: string; icon: string } | null;

interface SkillRow {
  id: string;
  memberId: string;
  memberFullName: string;
  unit: UnitRef;
  skill: { name: string; color: string };
  achievedDate: string;
  confirmedBy: string | null;
}
interface ProgressionRow {
  id: string;
  memberId: string;
  memberFullName: string;
  unit: UnitRef;
  level: { name: string; order: number; color: string };
  achievedDate: string;
  isOverride: boolean;
}
interface AwardRow {
  id: string;
  memberId: string;
  memberFullName: string;
  unit: UnitRef;
  award: { name: string; color: string };
  awardedDate: string;
  justification: string | null;
}
interface RoleRow {
  id: string;
  memberId: string;
  memberFullName: string;
  unit: UnitRef;
  role: { name: string };
  startDate: string;
  endDate: string | null;
  isCurrent: boolean;
}

const TABS: Array<{ key: TabKey; label: string; icon: IconData }> = [
  { key: 'skills', label: 'Vještarstva', icon: Icons.Compass },
  { key: 'progression', label: 'LZV nivoi', icon: Icons.Award },
  { key: 'awards', label: 'Priznanja i odlikovanja', icon: Icons.Medal },
  { key: 'roles', label: 'Funkcije (historija)', icon: Icons.Shield },
];

const ASSIGN_LABEL: Record<TabKey, string> = {
  skills: 'Dodijeli vještarstvo',
  progression: 'Dodijeli LZV nivo',
  awards: 'Dodijeli priznanje',
  roles: 'Dodijeli funkciju',
};
const MODAL_TITLE: Record<TabKey, string> = {
  skills: 'Dodjela vještarstva',
  progression: 'Dodjela LZV nivoa',
  awards: 'Dodjela priznanja / odlikovanja',
  roles: 'Dodjela funkcije u odredu',
};
const ITEM_LABEL: Record<TabKey, string> = {
  skills: 'Vještarstvo',
  progression: 'LZV nivo',
  awards: 'Priznanje',
  roles: 'Funkcija',
};
const EXTRA_LABEL: Record<TabKey, string> = {
  skills: 'Ko je potvrdio/la',
  progression: '',
  awards: 'Obrazloženje',
  roles: 'Napomena',
};

const TH = 'py-2 pr-4';
const TD = 'py-2.5 pr-4';
const DELETE_BUTTON = 'rounded p-1 text-ink-muted hover:text-danger';

@Component({
  selector: 'app-achievements-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    RouterLink,
    ButtonComponent,
    CardComponent,
    CardHeaderComponent,
    InputComponent,
    SelectComponent,
    IconComponent,
    ModalComponent,
    SkeletonComponent,
    UnitChipComponent,
  ],
  template: `
    <div class="space-y-5">
      <div class="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p class="font-mono text-[11px] uppercase tracking-widest text-olive">Poglavlje 04</p>
          <h1 class="font-display text-2xl font-bold text-ink">Dodjele i funkcije</h1>
          <p class="text-sm text-ink-muted">Evidencija vještarstava, LZV napretka, priznanja/odlikovanja i mandata funkcija u odredu.</p>
        </div>
        @if (canAssignCurrentTab()) {
          <button appButton variant="accent" (click)="openAssignModal()">
            <app-icon [img]="icons.Plus" class="h-4 w-4" />
            {{ assignLabel[tab()] }}
          </button>
        }
      </div>

      <div class="flex flex-wrap gap-2 border-b border-border pb-2">
        @for (t of tabs; track t.key) {
          <button
            type="button"
            (click)="tab.set(t.key)"
            [class]="
              'inline-flex items-center gap-2 rounded-journal px-3.5 py-2 text-sm font-medium transition-colors ' +
              (tab() === t.key ? 'bg-forest text-[#F4EFE4]' : 'bg-surface text-ink-muted border border-border hover:bg-surface-hover hover:text-ink')
            "
          >
            <app-icon [img]="t.icon" class="h-4 w-4" />
            {{ t.label }}
          </button>
        }
      </div>

      <app-card>
        @switch (tab()) {
          @case ('skills') {
            <app-card-header heading="Historija dodijeljenih vještarstava" />
            @if (skills.isLoading()) {
              <app-skeleton class="h-48 w-full" />
            } @else {
              <div class="overflow-x-auto">
                <table class="w-full text-left text-sm">
                  <thead class="border-b border-border text-xs uppercase text-ink-muted">
                    <tr>
                      <th class="${TH}">Član</th>
                      <th class="${TH}">Vod</th>
                      <th class="${TH}">Vještarstvo</th>
                      <th class="${TH}">Datum sticanja</th>
                      <th class="${TH}">Potvrdio/la</th>
                      <th class="py-2 text-right">Akcija</th>
                    </tr>
                  </thead>
                  <tbody class="divide-y divide-border">
                    @for (item of skills.data()?.items ?? []; track item.id) {
                      <tr class="hover:bg-surface-hover/70">
                        <td class="${TD} font-semibold">
                          <a [routerLink]="['/members', item.memberId]" class="hover:text-rust">{{ item.memberFullName }}</a>
                        </td>
                        <td class="${TD}">
                          <app-unit-chip [name]="item.unit?.name" [color]="item.unit?.color" [icon]="item.unit?.icon" />
                        </td>
                        <td class="${TD} font-medium text-forest">{{ item.skill.name }}</td>
                        <td class="${TD} font-mono text-xs tabular-nums">{{ formatDate(item.achievedDate) }}</td>
                        <td class="${TD} text-xs text-ink-muted">{{ item.confirmedBy || '—' }}</td>
                        <td class="py-2.5 text-right">
                          @if (auth.canEdit()) {
                            <button type="button" aria-label="Obriši zapis" (click)="remove('skills', item.id)" class="${DELETE_BUTTON}">
                              <app-icon [img]="icons.Trash2" class="h-4 w-4" />
                            </button>
                          }
                        </td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            }
          }

          @case ('progression') {
            <app-card-header
              heading="Historija dodijeljenih LZV nivoa"
              subtitle="Sistem automatski provjerava redoslijed (Prva → Druga → Treća zvijezda) i hronologiju."
            />
            @if (progression.isLoading()) {
              <app-skeleton class="h-48 w-full" />
            } @else {
              <div class="overflow-x-auto">
                <table class="w-full text-left text-sm">
                  <thead class="border-b border-border text-xs uppercase text-ink-muted">
                    <tr>
                      <th class="${TH}">Član</th>
                      <th class="${TH}">Vod</th>
                      <th class="${TH}">LZV nivo</th>
                      <th class="${TH}">Datum</th>
                      <th class="${TH}">Napomena</th>
                      <th class="py-2 text-right">Akcija</th>
                    </tr>
                  </thead>
                  <tbody class="divide-y divide-border">
                    @for (item of progression.data()?.items ?? []; track item.id) {
                      <tr class="hover:bg-surface-hover/70">
                        <td class="${TD} font-semibold">
                          <a [routerLink]="['/members', item.memberId]" class="hover:text-rust">{{ item.memberFullName }}</a>
                        </td>
                        <td class="${TD}">
                          <app-unit-chip [name]="item.unit?.name" [color]="item.unit?.color" [icon]="item.unit?.icon" />
                        </td>
                        <td class="${TD}">
                          <span
                            class="inline-block rounded-sm px-2 py-0.5 text-xs font-semibold text-[#FBF8F1]"
                            [style.background-color]="item.level.color"
                          >
                            {{ item.level.name }}
                          </span>
                        </td>
                        <td class="${TD} font-mono text-xs tabular-nums">{{ formatDate(item.achievedDate) }}</td>
                        <td class="${TD} text-xs text-ink-muted">{{ item.isOverride ? 'Odobren izuzetak' : 'Standardni redoslijed' }}</td>
                        <td class="py-2.5 text-right">
                          @if (auth.canEdit()) {
                            <button type="button" aria-label="Obriši zapis" (click)="remove('progression', item.id)" class="${DELETE_BUTTON}">
                              <app-icon [img]="icons.Trash2" class="h-4 w-4" />
                            </button>
                          }
                        </td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            }
          }

          @case ('awards') {
            <app-card-header heading="Priznanja i odlikovanja odreda" />
            @if (awards.isLoading()) {
              <app-skeleton class="h-48 w-full" />
            } @else {
              <div class="overflow-x-auto">
                <table class="w-full text-left text-sm">
                  <thead class="border-b border-border text-xs uppercase text-ink-muted">
                    <tr>
                      <th class="${TH}">Član</th>
                      <th class="${TH}">Priznanje / Odlikovanje</th>
                      <th class="${TH}">Datum dodjele</th>
                      <th class="${TH}">Obrazloženje</th>
                      <th class="py-2 text-right">Akcija</th>
                    </tr>
                  </thead>
                  <tbody class="divide-y divide-border">
                    @for (item of awards.data()?.items ?? []; track item.id) {
                      <tr class="hover:bg-surface-hover/70">
                        <td class="${TD} font-semibold">
                          <a [routerLink]="['/members', item.memberId]" class="hover:text-rust">{{ item.memberFullName }}</a>
                        </td>
                        <td class="${TD} font-medium" [style.color]="item.award.color">{{ item.award.name }}</td>
                        <td class="${TD} font-mono text-xs tabular-nums">{{ formatDate(item.awardedDate) }}</td>
                        <td class="${TD} text-xs text-ink-muted">{{ item.justification || '—' }}</td>
                        <td class="py-2.5 text-right">
                          @if (auth.isTroopLeaderOrAdmin()) {
                            <button type="button" aria-label="Obriši zapis" (click)="remove('awards', item.id)" class="${DELETE_BUTTON}">
                              <app-icon [img]="icons.Trash2" class="h-4 w-4" />
                            </button>
                          }
                        </td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            }
          }

          @case ('roles') {
            <app-card-header
              heading="Trenutne funkcije i arhiva mandata"
              subtitle="Zamjenjuje sheet ArhivaFunkcija uz sprečavanje preklapanja mandata."
            />
            @if (roles.isLoading()) {
              <app-skeleton class="h-48 w-full" />
            } @else {
              <div class="overflow-x-auto">
                <table class="w-full text-left text-sm">
                  <thead class="border-b border-border text-xs uppercase text-ink-muted">
                    <tr>
                      <th class="${TH}">Član</th>
                      <th class="${TH}">Funkcija</th>
                      <th class="${TH}">Period</th>
                      <th class="${TH}">Status</th>
                      <th class="py-2 text-right">Akcija</th>
                    </tr>
                  </thead>
                  <tbody class="divide-y divide-border">
                    @for (item of roles.data()?.items ?? []; track item.id) {
                      <tr class="hover:bg-surface-hover/70">
                        <td class="${TD} font-semibold">
                          <a [routerLink]="['/members', item.memberId]" class="hover:text-rust">{{ item.memberFullName }}</a>
                        </td>
                        <td class="${TD} font-medium text-forest">{{ item.role.name }}</td>
                        <td class="${TD} font-mono text-xs tabular-nums">
                          {{ formatDate(item.startDate) }} – {{ item.endDate ? formatDate(item.endDate) : 'danas' }}
                        </td>
                        <td class="${TD}">
                          <span
                            [class]="
                              'rounded-sm px-2 py-0.5 text-[11px] font-semibold ' +
                              (item.isCurrent ? 'bg-[var(--color-success-bg)] text-success' : 'bg-paper text-ink-muted')
                            "
                          >
                            {{ item.isCurrent ? 'Aktivna' : 'Završena' }}
                          </span>
                        </td>
                        <td class="py-2.5 text-right">
                          @if (auth.isTroopLeaderOrAdmin()) {
                            <button type="button" aria-label="Obriši zapis" (click)="remove('roles', item.id)" class="${DELETE_BUTTON}">
                              <app-icon [img]="icons.Trash2" class="h-4 w-4" />
                            </button>
                          }
                        </td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            }
          }
        }
      </app-card>

      <app-modal [open]="modalOpen()" (closed)="modalOpen.set(false)" [heading]="modalTitle[tab()]" size="sm">
        <div class="space-y-4">
          @if (errorMsg()) {
            <div role="alert" class="rounded-journal border border-danger/40 bg-[var(--color-danger-bg)] p-3 text-xs text-danger">
              {{ errorMsg() }}
            </div>
          }

          @if (overridePrompt()) {
            <div class="rounded-journal border border-warning bg-[var(--color-warning-bg)] p-3 text-xs space-y-2">
              <div class="flex items-start gap-2">
                <app-icon [img]="icons.AlertTriangle" class="mt-0.5 h-4 w-4 shrink-0 text-warning" />
                <div>
                  <p class="font-semibold text-warning">Upozorenje o LZV redoslijedu</p>
                  <p class="mt-0.5 text-ink">{{ overridePrompt() }}</p>
                </div>
              </div>
              <app-input
                label="Razlog izuzetka"
                [(ngModel)]="overrideReason"
                placeholder="npr. Odluka štaba odreda / prelazak iz drugog odreda"
              />
              <button appButton variant="accent" size="sm" (click)="assign(true)">Svjesno potvrdi izuzetak i dodijeli</button>
            </div>
          }

          <app-select label="Član" required [(ngModel)]="memberId" placeholder="Odaberite člana..." [options]="memberOptions()" />

          <app-select
            [label]="itemLabel[tab()]"
            required
            [(ngModel)]="catalogItemId"
            placeholder="Odaberite..."
            [options]="catalogOptions()"
          />

          <app-input
            [label]="tab() === 'roles' ? 'Datum početka mandata' : 'Datum sticanja / dodjele'"
            type="date"
            required
            [(ngModel)]="date"
          />

          @if (tab() === 'roles') {
            <app-input label="Datum završetka (prazno = aktivna funkcija)" type="date" [(ngModel)]="endDate" />
          }

          @if (tab() !== 'progression') {
            <app-input [label]="extraLabel[tab()]" [(ngModel)]="extraText" />
          }

          <div class="flex justify-end gap-2 pt-2">
            <button appButton variant="secondary" (click)="modalOpen.set(false)">Odustani</button>
            <button appButton variant="accent" [disabled]="!memberId() || !catalogItemId()" (click)="assign(false)">Evidentiraj</button>
          </div>
        </div>
      </app-modal>
    </div>
  `,
})
export class AchievementsPage {
  protected readonly auth = inject(AuthService);
  private readonly toast = inject(ToastService);
  private readonly queryClient = inject(QueryClient);
  protected readonly catalogs = injectCatalogs();

  protected readonly icons = Icons;
  protected readonly tabs = TABS;
  protected readonly assignLabel = ASSIGN_LABEL;
  protected readonly modalTitle = MODAL_TITLE;
  protected readonly itemLabel = ITEM_LABEL;
  protected readonly extraLabel = EXTRA_LABEL;
  protected readonly formatDate = formatDateBs;

  protected readonly tab = signal<TabKey>('skills');
  protected readonly modalOpen = signal(false);

  protected readonly memberId = signal('');
  protected readonly catalogItemId = signal('');
  protected readonly date = signal(todayIso());
  protected readonly endDate = signal('');
  protected readonly extraText = signal('');
  protected readonly overridePrompt = signal<string | null>(null);
  protected readonly overrideReason = signal('');
  protected readonly errorMsg = signal<string | null>(null);

  private readonly members = injectQuery(() => ({
    key: ['members', 'all-select'],
    fn: () => apiRequest<{ items: Array<{ id: string; fullName: string }> }>('/members?pageSize=200'),
  }));
  protected readonly skills = injectQuery(() => ({
    key: ['achievements', 'skills'],
    fn: () => apiRequest<{ items: SkillRow[] }>('/achievements/skills'),
  }));
  protected readonly progression = injectQuery(() => ({
    key: ['achievements', 'progression'],
    fn: () => apiRequest<{ items: ProgressionRow[] }>('/achievements/progression'),
  }));
  protected readonly awards = injectQuery(() => ({
    key: ['achievements', 'awards'],
    fn: () => apiRequest<{ items: AwardRow[] }>('/achievements/awards'),
  }));
  protected readonly roles = injectQuery(() => ({
    key: ['achievements', 'roles'],
    fn: () => apiRequest<{ items: RoleRow[] }>('/achievements/roles'),
  }));

  protected readonly canAssignCurrentTab = computed(() =>
    this.tab() === 'skills' || this.tab() === 'progression'
      ? this.auth.canEdit()
      : this.auth.isTroopLeaderOrAdmin()
  );

  protected readonly memberOptions = computed<SelectOption[]>(() =>
    (this.members.data()?.items ?? []).map((m) => ({ value: m.id, label: m.fullName }))
  );

  protected readonly catalogOptions = computed<SelectOption[]>(() => {
    const c = this.catalogs.data();
    switch (this.tab()) {
      case 'skills':
        return (c?.skills ?? []).map((s) => ({ value: s.id, label: s.name }));
      case 'progression':
        return (c?.progressionLevels ?? []).map((l) => ({ value: l.id, label: `${l.order}. ${l.name}` }));
      case 'awards':
        return (c?.awards ?? []).map((a) => ({ value: a.id, label: a.name }));
      default:
        return (c?.roles ?? []).map((r) => ({ value: r.id, label: r.name }));
    }
  });

  protected openAssignModal(): void {
    this.memberId.set('');
    this.catalogItemId.set('');
    this.date.set(todayIso());
    this.endDate.set('');
    this.extraText.set('');
    this.overridePrompt.set(null);
    this.overrideReason.set('');
    this.errorMsg.set(null);
    this.modalOpen.set(true);
  }

  protected async assign(overrideException: boolean): Promise<void> {
    this.errorMsg.set(null);
    const tab = this.tab();
    const memberId = this.memberId();
    const itemId = this.catalogItemId();
    const extra = this.extraText() || null;
    try {
      if (tab === 'skills') {
        await apiRequest('/achievements/skills', {
          method: 'POST',
          body: { memberId, skillId: itemId, achievedDate: this.date(), confirmedBy: extra },
        });
        this.toast.show('Vještarstvo je uspješno dodijeljeno i našiveno u knjižicu.', 'success', 'NAŠIVENO');
      } else if (tab === 'progression') {
        await apiRequest('/achievements/progression', {
          method: 'POST',
          body: {
            memberId,
            levelId: itemId,
            achievedDate: this.date(),
            overrideException,
            overrideReason: this.overrideReason() || null,
          },
        });
        this.toast.show('LZV nivo je uspješno dodijeljen.', 'success', 'DODIJELJENO');
      } else if (tab === 'awards') {
        await apiRequest('/achievements/awards', {
          method: 'POST',
          body: { memberId, awardId: itemId, awardedDate: this.date(), justification: extra },
        });
        this.toast.show('Priznanje/odlikovanje je evidentirano.', 'success', 'ODLIKOVANO');
      } else {
        await apiRequest('/achievements/roles', {
          method: 'POST',
          body: { memberId, roleId: itemId, startDate: this.date(), endDate: this.endDate() || null, notes: extra },
        });
        this.toast.show('Funkcija je uspješno dodijeljena.', 'success');
      }
      this.modalOpen.set(false);
      await this.queryClient.invalidate(['achievements', tab]);
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.code === 'LZV_ORDER_OVERRIDE_REQUIRED') {
          this.overridePrompt.set(err.message);
          return;
        }
        this.errorMsg.set(err.message);
      } else {
        this.errorMsg.set('Greška pri dodjeli.');
      }
    }
  }

  protected async remove(endpoint: TabKey, id: string): Promise<void> {
    if (!window.confirm('Obrisati ovaj zapis dodjele?')) return;
    await apiRequest(`/achievements/${endpoint}/${id}`, { method: 'DELETE' });
    this.toast.show('Zapis uklonjen.', 'warning');
    await this.queryClient.invalidate(['achievements', this.tab()]);
  }
}
