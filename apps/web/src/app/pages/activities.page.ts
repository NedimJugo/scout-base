import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import {
  createActivitySchema,
  formatDateBs,
  PARTICIPANT_ROLE_LABELS,
  type ParticipantRole,
} from '@scout-base/shared';
import { ApiError, apiRequest, errorMessage, todayIso } from '../core/api';
import { AuthService } from '../core/auth.service';
import { injectCatalogs, labelOptions, type SelectOption } from '../core/catalogs';
import { QueryClient, injectQuery } from '../core/query';
import { ToastService } from '../core/toast.service';
import { ButtonComponent } from '../shared/ui/button';
import { CardComponent, CardHeaderComponent } from '../shared/ui/card';
import { EmptyStateComponent } from '../shared/ui/empty-state';
import { InputComponent, SelectComponent } from '../shared/ui/form-controls';
import { IconComponent, Icons } from '../shared/ui/icon';
import { ModalComponent } from '../shared/ui/modal';
import { SkeletonComponent } from '../shared/ui/skeleton';
import { UnitChipComponent } from '../shared/ui/unit-chip';

interface ActivityItem {
  id: string;
  name: string;
  activityTypeId: string;
  activityType: { id: string; name: string; color: string };
  startDate: string;
  endDate: string | null;
  location: string | null;
  description: string | null;
  organizer: string | null;
  participantCount: number;
}

interface ActivityDetail {
  activity: ActivityItem & {
    participants: Array<{
      id: string;
      memberId: string;
      fullName: string;
      unit: { name: string; color: string; icon: string } | null;
      role: ParticipantRole;
      placement: string | null;
      phoneDisplay: string;
      guardians: Array<{ fullName: string; phoneDisplay: string }>;
    }>;
  };
}

interface SimpleMember {
  id: string;
  fullName: string;
  unit: { id: string; name: string; color: string; icon: string } | null;
}

interface ActivityForm {
  name: string;
  activityTypeId: string;
  startDate: string;
  endDate: string;
  location: string;
  organizer: string;
  description: string;
}

const WEEKDAYS = ['Pon', 'Uto', 'Sri', 'Čet', 'Pet', 'Sub', 'Ned'];

function emptyForm(activityTypeId = ''): ActivityForm {
  return {
    name: '',
    activityTypeId,
    startDate: todayIso(),
    endDate: '',
    location: '',
    organizer: '',
    description: '',
  };
}

@Component({
  selector: 'app-activities-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    RouterLink,
    ButtonComponent,
    CardComponent,
    CardHeaderComponent,
    EmptyStateComponent,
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
          <p class="font-mono text-[11px] uppercase tracking-widest text-olive">Poglavlje 03</p>
          <h1 class="font-display text-2xl font-bold text-ink">Aktivnosti i logorovanja</h1>
          <p class="text-sm text-ink-muted">Takmičenja, logorovanja, izleti i akcije odreda s brzom evidencijom učesnika.</p>
        </div>
        <div class="flex items-center gap-2">
          <div class="inline-flex rounded-journal border border-border bg-surface p-0.5">
            <button type="button" (click)="viewMode.set('list')" [class]="toggleClass(viewMode() === 'list')">
              <app-icon [img]="icons.List" class="h-3.5 w-3.5" /> Lista
            </button>
            <button type="button" (click)="viewMode.set('calendar')" [class]="toggleClass(viewMode() === 'calendar')">
              <app-icon [img]="icons.Calendar" class="h-3.5 w-3.5" /> Kalendar
            </button>
          </div>
          @if (auth.canEdit()) {
            <button appButton variant="accent" (click)="openCreate()">
              <app-icon [img]="icons.Plus" class="h-4 w-4" /> Nova aktivnost
            </button>
          }
        </div>
      </div>

      @if (list.isLoading()) {
        <app-skeleton class="h-72 w-full" />
      } @else if (activities().length === 0) {
        <app-empty-state
          illustration="tent"
          heading="Još nema aktivnosti"
          description="Dodajte prvo takmičenje, izlet ili logorovanje kako biste pratili učešća članova."
        >
          @if (auth.canEdit()) {
            <button emptyAction appButton variant="accent" (click)="openCreate()">
              <app-icon [img]="icons.Plus" class="h-4 w-4" /> Nova aktivnost
            </button>
          }
        </app-empty-state>
      } @else {
        <div class="grid gap-6 lg:grid-cols-12">
          <div [class]="selectedId() ? 'lg:col-span-6' : 'lg:col-span-12'">
            @if (viewMode() === 'list') {
              <div class="space-y-3">
                @for (act of activities(); track act.id) {
                  <button
                    type="button"
                    (click)="selectActivity(act.id)"
                    [class]="
                      'w-full rounded-journal border p-4 text-left transition-colors ' +
                      (selectedId() === act.id ? 'border-forest bg-surface ring-1 ring-forest' : 'border-border bg-surface hover:bg-surface-hover')
                    "
                  >
                    <div class="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <span
                          class="inline-block rounded-sm px-2 py-0.5 text-[11px] font-semibold text-[#FBF8F1]"
                          [style.background-color]="act.activityType.color"
                        >
                          {{ act.activityType.name }}
                        </span>
                        <h3 class="mt-1.5 font-display text-lg font-bold text-ink">{{ act.name }}</h3>
                      </div>
                      <span class="inline-flex items-center gap-1 rounded-sm border border-border bg-paper px-2.5 py-1 font-mono text-xs tabular-nums">
                        <app-icon [img]="icons.Users" class="h-3.5 w-3.5 text-forest" />
                        {{ act.participantCount }} učesnika
                      </span>
                    </div>
                    <div class="mt-2 flex flex-wrap gap-4 text-xs text-ink-muted">
                      <span class="inline-flex items-center gap-1 font-mono tabular-nums">
                        <app-icon [img]="icons.Calendar" class="h-3.5 w-3.5" />
                        {{ formatDate(act.startDate) }}{{ act.endDate && act.endDate !== act.startDate ? ' – ' + formatDate(act.endDate) : '' }}
                      </span>
                      @if (act.location) {
                        <span class="inline-flex items-center gap-1">
                          <app-icon [img]="icons.MapPin" class="h-3.5 w-3.5" /> {{ act.location }}
                        </span>
                      }
                    </div>
                  </button>
                }
              </div>
            } @else {
              <app-card>
                <div class="mb-4 flex items-center justify-between">
                  <button appButton variant="secondary" size="sm" aria-label="Prethodni mjesec" (click)="shiftMonth(-1)">
                    <app-icon [img]="icons.ChevronLeft" class="h-4 w-4" />
                  </button>
                  <h2 class="font-display text-lg font-bold capitalize text-ink">{{ monthLabel() }}</h2>
                  <button appButton variant="secondary" size="sm" aria-label="Sljedeći mjesec" (click)="shiftMonth(1)">
                    <app-icon [img]="icons.ChevronRight" class="h-4 w-4" />
                  </button>
                </div>
                <div class="grid grid-cols-7 gap-1 text-center text-[11px] font-semibold uppercase text-ink-muted mb-1">
                  @for (d of weekdays; track d) {
                    <div class="py-1">{{ d }}</div>
                  }
                </div>
                <div class="grid grid-cols-7 gap-1">
                  @for (blank of calendar().blanks; track $index) {
                    <div class="h-20 rounded-sm bg-paper/40"></div>
                  }
                  @for (day of calendar().days; track day.iso) {
                    <div class="h-20 overflow-y-auto rounded-sm border border-border bg-paper p-1 text-left">
                      <span class="font-mono text-[11px] tabular-nums text-ink-muted">{{ day.dayNum }}</span>
                      <div class="mt-0.5 space-y-0.5">
                        @for (a of day.activities; track a.id) {
                          <button
                            type="button"
                            (click)="selectedId.set(a.id)"
                            class="block w-full truncate rounded-sm px-1 py-0.5 text-left text-[10px] font-semibold text-[#FBF8F1]"
                            [style.background-color]="a.activityType.color"
                          >
                            {{ a.name }}
                          </button>
                        }
                      </div>
                    </div>
                  }
                </div>
              </app-card>
            }
          </div>

          @if (selectedId() && detail.data(); as d) {
            <div class="lg:col-span-6">
              <app-card>
                <app-card-header [heading]="d.activity.name" [subtitle]="detailSubtitle()">
                  @if (auth.canEdit()) {
                    <button cardAction appButton variant="accent" size="sm" (click)="addPartOpen.set(true)">
                      <app-icon [img]="icons.UserPlus" class="h-3.5 w-3.5" /> Dodaj učesnike
                    </button>
                  }
                </app-card-header>

                @if (d.activity.description) {
                  <p class="mb-4 rounded-journal bg-paper p-3 text-sm text-ink">{{ d.activity.description }}</p>
                }

                <h3 class="mb-2.5 text-xs font-semibold uppercase tracking-wide text-ink-muted">
                  Spisak učesnika ({{ d.activity.participants.length }})
                </h3>
                @if (d.activity.participants.length === 0) {
                  <p class="text-sm text-ink-muted">Još nema prijavljenih učesnika.</p>
                } @else {
                  <ul class="divide-y divide-border">
                    @for (p of d.activity.participants; track p.id) {
                      <li class="flex items-center justify-between gap-2 py-2.5">
                        <div class="min-w-0">
                          <div class="flex items-center gap-2">
                            <a [routerLink]="['/members', p.memberId]" class="font-semibold text-sm text-ink hover:text-rust">{{ p.fullName }}</a>
                            <app-unit-chip [name]="p.unit?.name" [color]="p.unit?.color" [icon]="p.unit?.icon" />
                          </div>
                          <p class="mt-0.5 text-xs text-ink-muted">
                            {{ roleLabels[p.role] }} · Tel: {{ p.phoneDisplay }}{{
                              p.guardians[0] ? ' · Rod.: ' + p.guardians[0].fullName + ' (' + p.guardians[0].phoneDisplay + ')' : ''
                            }}
                          </p>
                        </div>
                        @if (auth.canEdit()) {
                          <button
                            type="button"
                            (click)="removeParticipant(p.memberId)"
                            aria-label="Ukloni učesnika"
                            class="rounded p-1.5 text-ink-muted hover:bg-surface-hover hover:text-danger"
                          >
                            <app-icon [img]="icons.Trash2" class="h-4 w-4" />
                          </button>
                        }
                      </li>
                    }
                  </ul>
                }
              </app-card>
            </div>
          }
        </div>
      }

      <!-- New activity -->
      <app-modal [open]="createOpen()" (closed)="createOpen.set(false)" heading="Nova aktivnost odreda" size="md">
        <form (ngSubmit)="createActivity()" class="space-y-4">
          <app-input
            label="Naziv aktivnosti"
            name="name"
            required
            [ngModel]="form().name"
            (ngModelChange)="patchForm({ name: $event })"
            [error]="formErrors()['name']"
            placeholder="npr. Jesenje takmičenje Konjic"
          />
          <app-select
            label="Tip aktivnosti"
            name="activityTypeId"
            required
            [ngModel]="form().activityTypeId"
            (ngModelChange)="patchForm({ activityTypeId: $event })"
            [error]="formErrors()['activityTypeId']"
            placeholder="Odaberite tip..."
            [options]="activityTypeOptions()"
          />
          <div class="grid gap-3 sm:grid-cols-2">
            <app-input
              label="Datum početka"
              name="startDate"
              type="date"
              required
              [ngModel]="form().startDate"
              (ngModelChange)="patchForm({ startDate: $event })"
              [error]="formErrors()['startDate']"
            />
            <app-input
              label="Datum završetka (opcionalno)"
              name="endDate"
              type="date"
              [ngModel]="form().endDate"
              (ngModelChange)="patchForm({ endDate: $event })"
              [error]="formErrors()['endDate']"
            />
          </div>
          <div class="grid gap-3 sm:grid-cols-2">
            <app-input label="Lokacija" name="location" [ngModel]="form().location" (ngModelChange)="patchForm({ location: $event })" />
            <app-input label="Organizator" name="organizer" [ngModel]="form().organizer" (ngModelChange)="patchForm({ organizer: $event })" />
          </div>
          <div>
            <label for="activity-description" class="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink-muted">Opis</label>
            <textarea
              id="activity-description"
              name="description"
              rows="3"
              [ngModel]="form().description"
              (ngModelChange)="patchForm({ description: $event })"
              class="w-full rounded-journal border border-border bg-surface px-3 py-2 text-sm text-ink"
            ></textarea>
          </div>
          <div class="flex justify-end gap-2 pt-2">
            <button appButton variant="secondary" (click)="createOpen.set(false)">Odustani</button>
            <button appButton type="submit" variant="accent">Sačuvaj aktivnost</button>
          </div>
        </form>
      </app-modal>

      <!-- Quick add participants -->
      <app-modal
        [open]="addPartOpen()"
        (closed)="addPartOpen.set(false)"
        heading="Brzo dodavanje učesnika"
        subtitle="Pretražite članove ili filtrirajte po vodu i označite više učesnika odjednom."
        size="md"
      >
        <div class="space-y-3.5">
          <div class="grid gap-2.5 sm:grid-cols-3">
            <div class="relative sm:col-span-2">
              <app-icon [img]="icons.Search" class="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-ink-muted" />
              <input
                type="text"
                [value]="partSearch()"
                (input)="partSearch.set($any($event.target).value)"
                placeholder="Pretraži člana..."
                class="w-full rounded-journal border border-border bg-paper py-2 pl-9 pr-3 text-sm text-ink"
              />
            </div>
            <app-select [(ngModel)]="partUnitFilter" placeholder="Svi vodovi" [options]="unitOptions()" />
          </div>

          <app-select label="Uloga odabranih učesnika" [(ngModel)]="pickedRole" [options]="roleOptions" />

          <div class="max-h-64 overflow-y-auto rounded-journal border border-border bg-paper divide-y divide-border">
            @if (filteredPool().length === 0) {
              <p class="p-4 text-center text-xs text-ink-muted">Nema dostupnih članova za ovaj filter.</p>
            } @else {
              @for (m of filteredPool(); track m.id) {
                <label class="flex cursor-pointer items-center justify-between gap-2 px-3 py-2 text-sm hover:bg-surface-hover">
                  <span class="flex items-center gap-2.5">
                    <input
                      type="checkbox"
                      [checked]="pickedMembers().includes(m.id)"
                      (change)="togglePicked(m.id)"
                      class="accent-forest"
                    />
                    <span class="font-medium text-ink">{{ m.fullName }}</span>
                  </span>
                  <app-unit-chip [name]="m.unit?.name" [color]="m.unit?.color" [icon]="m.unit?.icon" />
                </label>
              }
            }
          </div>

          <div class="flex items-center justify-between pt-2">
            <span class="text-xs text-ink-muted tabular-nums">Odabrano: <strong>{{ pickedMembers().length }}</strong></span>
            <div class="flex gap-2">
              <button appButton variant="secondary" (click)="addPartOpen.set(false)">Otkaži</button>
              <button appButton variant="accent" [disabled]="pickedMembers().length === 0" (click)="addParticipants()">
                Dodaj ({{ pickedMembers().length }})
              </button>
            </div>
          </div>
        </div>
      </app-modal>
    </div>
  `,
})
export class ActivitiesPage {
  /** ?selected= query parameter (e.g. from quick search or the dashboard). */
  readonly selected = input<string>();

  protected readonly auth = inject(AuthService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  private readonly queryClient = inject(QueryClient);
  protected readonly catalogs = injectCatalogs();

  protected readonly icons = Icons;
  protected readonly weekdays = WEEKDAYS;
  protected readonly formatDate = formatDateBs;
  protected readonly roleLabels = PARTICIPANT_ROLE_LABELS;
  protected readonly roleOptions = labelOptions(PARTICIPANT_ROLE_LABELS);

  protected readonly viewMode = signal<'list' | 'calendar'>('list');
  protected readonly selectedId = signal<string | null>(null);
  protected readonly calMonth = signal(new Date(new Date().getFullYear(), new Date().getMonth(), 1));

  protected readonly createOpen = signal(false);
  protected readonly form = signal<ActivityForm>(emptyForm());
  protected readonly formErrors = signal<Record<string, string>>({});

  protected readonly addPartOpen = signal(false);
  protected readonly partSearch = signal('');
  protected readonly partUnitFilter = signal('');
  protected readonly pickedMembers = signal<string[]>([]);
  protected readonly pickedRole = signal<ParticipantRole>('PARTICIPANT');

  protected readonly list = injectQuery(() => ({
    key: ['activities'],
    fn: () => apiRequest<{ items: ActivityItem[] }>('/activities'),
  }));

  protected readonly detail = injectQuery(() => {
    const id = this.selectedId();
    return {
      key: ['activity', id],
      fn: () => apiRequest<ActivityDetail>(`/activities/${id}`),
      enabled: Boolean(id),
    };
  });

  private readonly membersPool = injectQuery(() => ({
    key: ['members', 'picker'],
    fn: () => apiRequest<{ items: SimpleMember[] }>('/members?active=true&pageSize=200'),
    enabled: this.addPartOpen(),
  }));

  protected readonly activities = computed(() => this.list.data()?.items ?? []);

  protected readonly unitOptions = computed<SelectOption[]>(() =>
    (this.catalogs.data()?.units ?? []).map((u) => ({ value: u.id, label: u.name }))
  );
  protected readonly activityTypeOptions = computed<SelectOption[]>(() =>
    (this.catalogs.data()?.activityTypes ?? []).map((t) => ({ value: t.id, label: t.name }))
  );

  protected readonly monthLabel = computed(() =>
    this.calMonth().toLocaleDateString('bs-BA', { month: 'long', year: 'numeric' })
  );

  protected readonly calendar = computed(() => {
    const month = this.calMonth();
    const year = month.getFullYear();
    const m = month.getMonth();
    const firstWeekday = (new Date(year, m, 1).getDay() + 6) % 7; // Monday = 0
    const daysInMonth = new Date(year, m + 1, 0).getDate();
    const activities = this.activities();
    return {
      blanks: Array.from({ length: firstWeekday }),
      days: Array.from({ length: daysInMonth }, (_, idx) => {
        const dayNum = idx + 1;
        const iso = `${year}-${String(m + 1).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;
        return { dayNum, iso, activities: activities.filter((a) => a.startDate === iso) };
      }),
    };
  });

  protected readonly detailSubtitle = computed(() => {
    const a = this.detail.data()?.activity;
    if (!a) return '';
    return `${a.activityType.name} · ${formatDateBs(a.startDate)}${a.location ? ` · ${a.location}` : ''}`;
  });

  protected readonly filteredPool = computed(() => {
    const existing = new Set(this.detail.data()?.activity.participants.map((p) => p.memberId) ?? []);
    const search = this.partSearch().trim().toLowerCase();
    const unit = this.partUnitFilter();
    return (this.membersPool.data()?.items ?? []).filter((m) => {
      if (existing.has(m.id)) return false;
      if (unit && m.unit?.id !== unit) return false;
      if (search && !m.fullName.toLowerCase().includes(search)) return false;
      return true;
    });
  });

  constructor() {
    effect(() => {
      const sel = this.selected();
      if (sel) this.selectedId.set(sel);
    });
  }

  protected toggleClass(active: boolean): string {
    return (
      'inline-flex items-center gap-1.5 rounded-sm px-3 py-1.5 text-xs font-medium ' +
      (active ? 'bg-forest text-[#F4EFE4]' : 'text-ink-muted hover:text-ink')
    );
  }

  protected selectActivity(id: string): void {
    this.selectedId.set(id);
    void this.router.navigate([], { queryParams: { selected: id } });
  }

  protected shiftMonth(delta: number): void {
    const current = this.calMonth();
    this.calMonth.set(new Date(current.getFullYear(), current.getMonth() + delta, 1));
  }

  protected openCreate(): void {
    this.form.set(emptyForm(this.catalogs.data()?.activityTypes[0]?.id ?? ''));
    this.formErrors.set({});
    this.createOpen.set(true);
  }

  protected patchForm(patch: Partial<ActivityForm>): void {
    this.form.update((f) => ({ ...f, ...patch }));
  }

  protected togglePicked(id: string): void {
    this.pickedMembers.update((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  protected async createActivity(): Promise<void> {
    this.formErrors.set({});
    const parsed = createActivitySchema.safeParse({ ...this.form(), endDate: this.form().endDate || null });
    if (!parsed.success) {
      const errs: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? '_form');
        if (!errs[key]) errs[key] = issue.message;
      }
      this.formErrors.set(errs);
      return;
    }
    try {
      const res = await apiRequest<{ activity: { id: string } }>('/activities', {
        method: 'POST',
        body: parsed.data,
      });
      this.toast.show(`Aktivnost "${parsed.data.name}" je kreirana.`, 'success');
      this.createOpen.set(false);
      this.selectedId.set(res.activity.id);
      await this.queryClient.invalidate(['activities']);
    } catch (err) {
      this.toast.show(err instanceof ApiError ? err.message : 'Greška pri kreiranju aktivnosti.', 'error');
    }
  }

  protected async addParticipants(): Promise<void> {
    const id = this.selectedId();
    const picked = this.pickedMembers();
    if (!id || picked.length === 0) return;
    try {
      const res = await apiRequest<{ added: number; skipped: number }>(`/activities/${id}/participants`, {
        method: 'POST',
        body: { participants: picked.map((memberId) => ({ memberId, role: this.pickedRole() })) },
      });
      this.toast.show(`Dodano ${res.added} učesnika na aktivnost.`, 'success');
      this.addPartOpen.set(false);
      this.pickedMembers.set([]);
      await this.queryClient.invalidate(['activity', id]);
      await this.queryClient.invalidate(['activities']);
    } catch (err) {
      this.toast.show(errorMessage(err, 'Greška pri dodavanju učesnika.'), 'error');
    }
  }

  protected async removeParticipant(memberId: string): Promise<void> {
    const id = this.selectedId();
    if (!id) return;
    await apiRequest(`/activities/${id}/participants/${memberId}`, { method: 'DELETE' });
    this.toast.show('Učesnik uklonjen s aktivnosti.', 'warning');
    await this.queryClient.invalidate(['activity', id]);
    await this.queryClient.invalidate(['activities']);
  }
}
