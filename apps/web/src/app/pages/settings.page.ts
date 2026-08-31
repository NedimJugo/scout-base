import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { formatDateBs, USER_ROLE_LABELS, type UserRole } from '@scout-base/shared';
import { apiRequest, errorMessage } from '../core/api';
import { AuthService } from '../core/auth.service';
import { CATALOGS_KEY, injectCatalogs, labelOptions, type SelectOption } from '../core/catalogs';
import { QueryClient, injectQuery } from '../core/query';
import { ToastService } from '../core/toast.service';
import { ButtonComponent } from '../shared/ui/button';
import { CardComponent, CardHeaderComponent } from '../shared/ui/card';
import { InputComponent, SelectComponent } from '../shared/ui/form-controls';
import { IconComponent, Icons } from '../shared/ui/icon';
import { ModalComponent } from '../shared/ui/modal';
import { UnitChipComponent } from '../shared/ui/unit-chip';

type SettingsTab = 'units' | 'roles' | 'skills' | 'progression' | 'awards' | 'activityTypes' | 'users' | 'audit';

interface AdminUserRow {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  role: UserRole;
  unit: { id: string; name: string; color: string } | null;
  active: boolean;
}

interface AuditLogRow {
  id: string;
  action: string;
  entityType: string;
  entityId: string | null;
  oldValues: Record<string, unknown> | null;
  newValues: Record<string, unknown> | null;
  createdAt: string;
  user: { firstName: string; lastName: string; email: string } | null;
}

const TABS: Array<{ key: SettingsTab; label: string; adminOnly?: boolean }> = [
  { key: 'units', label: 'Vodovi' },
  { key: 'roles', label: 'Funkcije' },
  { key: 'skills', label: 'Vještarstva' },
  { key: 'progression', label: 'LZV nivoi' },
  { key: 'awards', label: 'Priznanja' },
  { key: 'activityTypes', label: 'Tipovi aktivnosti' },
  { key: 'users', label: 'Korisnici i uloge', adminOnly: true },
  { key: 'audit', label: 'Audit log' },
];

const ROW = 'flex items-center justify-between py-2.5 text-sm';
const DELETE_BUTTON = 'rounded p-1.5 text-ink-muted hover:text-danger';

@Component({
  selector: 'app-settings-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    ButtonComponent,
    CardComponent,
    CardHeaderComponent,
    InputComponent,
    SelectComponent,
    IconComponent,
    ModalComponent,
    UnitChipComponent,
  ],
  template: `
    <div class="space-y-5">
      <div class="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p class="font-mono text-[11px] uppercase tracking-widest text-olive">Poglavlje 08</p>
          <h1 class="font-display text-2xl font-bold text-ink">Postavke, šifarnici i sigurnost</h1>
          <p class="text-sm text-ink-muted">Svi šifarnici odreda uređuju se direktno iz aplikacije, uz kontrolu uloga i potpuni audit trag.</p>
        </div>
        @if (auth.isAdmin() && tab() !== 'audit') {
          <button appButton variant="accent" (click)="modalOpen.set(true)">
            <app-icon [img]="icons.Plus" class="h-4 w-4" />
            {{ tab() === 'users' ? 'Novi korisnik' : 'Dodaj stavku' }}
          </button>
        }
      </div>

      <div class="flex flex-wrap gap-1.5 border-b border-border pb-2.5">
        @for (t of visibleTabs(); track t.key) {
          <button
            type="button"
            (click)="tab.set(t.key)"
            [class]="
              'rounded-journal px-3 py-1.5 text-xs font-semibold transition-colors ' +
              (tab() === t.key ? 'bg-forest text-[#F4EFE4]' : 'border border-border bg-surface text-ink-muted hover:text-ink')
            "
          >
            {{ t.label }}
          </button>
        }
      </div>

      <app-card>
        @switch (tab()) {
          @case ('units') {
            <app-card-header heading="Šifarnik vodova" subtitle="Dobni rasponi, boje i ikonice vodova" />
            <div class="divide-y divide-border">
              @for (u of catalogs.data()?.units ?? []; track u.id) {
                <div class="flex items-center justify-between py-2.5">
                  <div class="flex items-center gap-3">
                    <app-unit-chip [name]="u.name" [color]="u.color" [icon]="u.icon" size="md" />
                    <span class="font-mono text-xs tabular-nums text-ink-muted">
                      {{ u.minAge }}–{{ u.maxAge }} god. · {{ u._count?.currentMembers ?? 0 }} članova
                    </span>
                  </div>
                  @if (auth.isAdmin()) {
                    <button type="button" aria-label="Obriši vod" (click)="remove('units', u.id)" class="${DELETE_BUTTON}">
                      <app-icon [img]="icons.Trash2" class="h-4 w-4" />
                    </button>
                  }
                </div>
              }
            </div>
          }

          @case ('roles') {
            <app-card-header heading="Šifarnik funkcija u odredu" />
            <div class="divide-y divide-border">
              @for (r of catalogs.data()?.roles ?? []; track r.id) {
                <div class="${ROW}">
                  <div class="flex items-center gap-2">
                    <span class="font-semibold text-ink">{{ r.name }}</span>
                    @if (r.isUniqueActive) {
                      <span class="rounded-sm bg-olive/15 px-2 py-0.5 text-[10px] font-semibold text-forest">Jedna osoba u isto vrijeme</span>
                    }
                  </div>
                  @if (auth.isAdmin()) {
                    <button type="button" aria-label="Obriši funkciju" (click)="remove('roles', r.id)" class="${DELETE_BUTTON}">
                      <app-icon [img]="icons.Trash2" class="h-4 w-4" />
                    </button>
                  }
                </div>
              }
            </div>
          }

          @case ('skills') {
            <app-card-header heading="Šifarnik vještarstava" />
            <div class="divide-y divide-border">
              @for (s of catalogs.data()?.skills ?? []; track s.id) {
                <div class="${ROW}">
                  <div class="flex items-center gap-2.5">
                    <span class="h-3.5 w-3.5 rounded-full" [style.background-color]="s.color"></span>
                    <span class="font-semibold text-ink">{{ s.name }}</span>
                  </div>
                  @if (auth.isAdmin()) {
                    <button type="button" aria-label="Obriši vještarstvo" (click)="remove('skills', s.id)" class="${DELETE_BUTTON}">
                      <app-icon [img]="icons.Trash2" class="h-4 w-4" />
                    </button>
                  }
                </div>
              }
            </div>
          }

          @case ('progression') {
            <app-card-header heading="Šifarnik LZV nivoa (redoslijed je bitan)" />
            <div class="divide-y divide-border">
              @for (l of catalogs.data()?.progressionLevels ?? []; track l.id) {
                <div class="${ROW}">
                  <div class="flex items-center gap-3">
                    <span class="font-mono text-xs font-bold text-rust">#{{ l.order }}</span>
                    <span class="font-semibold text-ink">{{ l.name }}</span>
                  </div>
                  @if (auth.isAdmin()) {
                    <button type="button" aria-label="Obriši LZV nivo" (click)="remove('progression-levels', l.id)" class="${DELETE_BUTTON}">
                      <app-icon [img]="icons.Trash2" class="h-4 w-4" />
                    </button>
                  }
                </div>
              }
            </div>
          }

          @case ('awards') {
            <app-card-header heading="Šifarnik priznanja i odlikovanja" />
            <div class="divide-y divide-border">
              @for (a of catalogs.data()?.awards ?? []; track a.id) {
                <div class="${ROW}">
                  <div class="flex items-center gap-2.5">
                    <span class="h-3.5 w-3.5 rounded-sm" [style.background-color]="a.color"></span>
                    <span class="font-semibold text-ink">{{ a.name }}</span>
                  </div>
                  @if (auth.isAdmin()) {
                    <button type="button" aria-label="Obriši priznanje" (click)="remove('awards', a.id)" class="${DELETE_BUTTON}">
                      <app-icon [img]="icons.Trash2" class="h-4 w-4" />
                    </button>
                  }
                </div>
              }
            </div>
          }

          @case ('activityTypes') {
            <app-card-header heading="Šifarnik tipova aktivnosti" />
            <div class="divide-y divide-border">
              @for (t of catalogs.data()?.activityTypes ?? []; track t.id) {
                <div class="${ROW}">
                  <span class="rounded-sm px-2.5 py-0.5 text-xs font-semibold text-[#FBF8F1]" [style.background-color]="t.color">
                    {{ t.name }}
                  </span>
                  @if (auth.isAdmin()) {
                    <button type="button" aria-label="Obriši tip aktivnosti" (click)="remove('activity-types', t.id)" class="${DELETE_BUTTON}">
                      <app-icon [img]="icons.Trash2" class="h-4 w-4" />
                    </button>
                  }
                </div>
              }
            </div>
          }

          @case ('users') {
            @if (auth.isAdmin()) {
              <app-card-header
                heading="Korisnici sistema i uloge pristupa"
                subtitle="Vođa voda vidi samo svoj vod; uloga Čitanje ne vidi kontakte roditelja."
              />
              <div class="divide-y divide-border">
                @for (u of users.data()?.items ?? []; track u.id) {
                  <div class="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
                    <div>
                      <p class="font-semibold text-ink">
                        {{ u.firstName }} {{ u.lastName }}
                        <span class="font-mono text-xs font-normal text-ink-muted">({{ u.email }})</span>
                      </p>
                      <p class="mt-0.5 flex items-center gap-2 text-xs text-ink-muted">
                        <app-icon [img]="icons.ShieldCheck" class="h-3.5 w-3.5 text-forest" />
                        {{ roleLabels[u.role] }}
                        @if (u.unit) {
                          <app-unit-chip [name]="u.unit.name" [color]="u.unit.color" />
                        }
                      </p>
                    </div>
                    <span
                      [class]="
                        'rounded-sm px-2 py-0.5 text-xs font-semibold ' +
                        (u.active ? 'bg-[var(--color-success-bg)] text-success' : 'bg-paper text-ink-muted')
                      "
                    >
                      {{ u.active ? 'Aktivan' : 'Deaktiviran' }}
                    </span>
                  </div>
                }
              </div>
            }
          }

          @case ('audit') {
            <app-card-header heading="Audit log (trag izmjena)" subtitle="Ko je, šta i kada promijenio u evidenciji odreda" />
            <div class="divide-y divide-border">
              @for (log of audit.data()?.items ?? []; track log.id) {
                <div class="flex flex-wrap items-start justify-between gap-2 py-2.5 text-xs">
                  <div>
                    <span class="mr-2 rounded-sm bg-paper border border-border px-1.5 py-0.5 font-mono font-semibold text-forest">
                      {{ log.action }}
                    </span>
                    <strong class="text-ink">{{ log.entityType }}</strong>
                    @if (log.user) {
                      <span class="ml-2 text-ink-muted">— {{ log.user.firstName }} {{ log.user.lastName }}</span>
                    }
                    @if (log.newValues) {
                      <pre class="mt-1 max-w-xl overflow-x-auto rounded bg-paper p-1.5 font-mono text-[10px] text-ink-muted">{{ json(log.newValues) }}</pre>
                    }
                  </div>
                  <span class="inline-flex items-center gap-1 font-mono tabular-nums text-ink-muted">
                    <app-icon [img]="icons.History" class="h-3 w-3" /> {{ formatDate(log.createdAt) }}
                  </span>
                </div>
              }
            </div>
          }
        }
      </app-card>

      <app-modal
        [open]="modalOpen()"
        (closed)="modalOpen.set(false)"
        [heading]="tab() === 'users' ? 'Novi korisnik sistema' : 'Nova stavka u šifarniku'"
        size="sm"
      >
        <div class="space-y-3.5">
          @if (tab() === 'users') {
            <div class="grid grid-cols-2 gap-2.5">
              <app-input label="Ime" required [(ngModel)]="uFirst" />
              <app-input label="Prezime" required [(ngModel)]="uLast" />
            </div>
            <app-input label="Email" type="email" required [(ngModel)]="uEmail" />
            <app-input label="Lozinka (min 8 znakova)" type="password" required [(ngModel)]="uPass" />
            <app-select label="Uloga" [(ngModel)]="uRole" [options]="userRoleOptions" />
            @if (uRole() === 'UNIT_LEADER') {
              <app-select
                label="Dodijeljeni vod"
                required
                [(ngModel)]="uUnitId"
                placeholder="Odaberite vod..."
                [options]="unitOptions()"
              />
            }
          } @else {
            <app-input label="Naziv" required [(ngModel)]="name" />
            @if (tab() === 'units') {
              <div class="grid grid-cols-2 gap-2.5">
                <app-input label="Min. godina" type="number" [(ngModel)]="minAge" />
                <app-input label="Max. godina" type="number" [(ngModel)]="maxAge" />
              </div>
            }
            @if (tab() === 'progression') {
              <app-input label="Redoslijed (order)" type="number" [(ngModel)]="order" />
            }
            @if (tab() === 'roles') {
              <label class="flex items-center gap-2 text-xs text-ink">
                <input
                  type="checkbox"
                  [checked]="isUniqueActive()"
                  (change)="isUniqueActive.set($any($event.target).checked)"
                  class="accent-forest"
                />
                Smije obavljati samo jedna osoba u isto vrijeme (npr. Starješina)
              </label>
            }
            @if (tab() !== 'roles') {
              <div class="flex items-center gap-3">
                <app-input label="HEX boja" [(ngModel)]="color" />
                <input
                  type="color"
                  aria-label="Odaberi boju"
                  [value]="color()"
                  (input)="color.set($any($event.target).value)"
                  class="mt-5 h-9 w-12 cursor-pointer rounded border border-border"
                />
              </div>
            }
            @if (tab() === 'units' || tab() === 'skills' || tab() === 'activityTypes') {
              <app-input label="Ikona (star, bird, feather, waves, compass, tent)" [(ngModel)]="icon" />
            }
          }
          <div class="flex justify-end gap-2 pt-2">
            <button appButton variant="secondary" (click)="modalOpen.set(false)">Odustani</button>
            <button appButton variant="accent" (click)="create()">
              <app-icon [img]="icons.Users" class="h-4 w-4" /> Sačuvaj
            </button>
          </div>
        </div>
      </app-modal>
    </div>
  `,
})
export class SettingsPage {
  protected readonly auth = inject(AuthService);
  private readonly toast = inject(ToastService);
  private readonly queryClient = inject(QueryClient);
  protected readonly catalogs = injectCatalogs();

  protected readonly icons = Icons;
  protected readonly formatDate = formatDateBs;
  protected readonly roleLabels = USER_ROLE_LABELS;
  protected readonly userRoleOptions = labelOptions(USER_ROLE_LABELS);

  protected readonly tab = signal<SettingsTab>('units');
  protected readonly modalOpen = signal(false);

  // New catalog item
  protected readonly name = signal('');
  protected readonly color = signal('#1F3D2B');
  protected readonly icon = signal('compass');
  protected readonly minAge = signal('7');
  protected readonly maxAge = signal('11');
  protected readonly order = signal('8');
  protected readonly isUniqueActive = signal(false);

  // New user
  protected readonly uEmail = signal('');
  protected readonly uPass = signal('');
  protected readonly uFirst = signal('');
  protected readonly uLast = signal('');
  protected readonly uRole = signal<UserRole>('UNIT_LEADER');
  protected readonly uUnitId = signal('');

  protected readonly users = injectQuery(() => ({
    key: ['admin', 'users'],
    fn: () => apiRequest<{ items: AdminUserRow[] }>('/admin/users'),
    enabled: this.auth.isAdmin() && this.tab() === 'users',
  }));

  protected readonly audit = injectQuery(() => ({
    key: ['admin', 'audit'],
    fn: () => apiRequest<{ items: AuditLogRow[] }>('/admin/audit-logs'),
    enabled: this.tab() === 'audit',
  }));

  protected readonly visibleTabs = computed(() => TABS.filter((t) => !t.adminOnly || this.auth.isAdmin()));
  protected readonly unitOptions = computed<SelectOption[]>(() =>
    (this.catalogs.data()?.units ?? []).map((u) => ({ value: u.id, label: u.name }))
  );

  protected json(value: unknown): string {
    return JSON.stringify(value);
  }

  protected async create(): Promise<void> {
    const tab = this.tab();
    const name = this.name();
    try {
      if (tab === 'units') {
        await apiRequest('/catalogs/units', {
          method: 'POST',
          body: { name, minAge: Number(this.minAge()), maxAge: Number(this.maxAge()), color: this.color(), icon: this.icon() },
        });
      } else if (tab === 'roles') {
        await apiRequest('/catalogs/roles', { method: 'POST', body: { name, isUniqueActive: this.isUniqueActive() } });
      } else if (tab === 'skills') {
        await apiRequest('/catalogs/skills', { method: 'POST', body: { name, color: this.color(), icon: this.icon() } });
      } else if (tab === 'progression') {
        await apiRequest('/catalogs/progression-levels', {
          method: 'POST',
          body: { name, order: Number(this.order()), color: this.color() },
        });
      } else if (tab === 'awards') {
        await apiRequest('/catalogs/awards', { method: 'POST', body: { name, color: this.color() } });
      } else if (tab === 'activityTypes') {
        await apiRequest('/catalogs/activity-types', {
          method: 'POST',
          body: { name, color: this.color(), icon: this.icon() },
        });
      } else if (tab === 'users') {
        await apiRequest('/admin/users', {
          method: 'POST',
          body: {
            email: this.uEmail(),
            password: this.uPass(),
            firstName: this.uFirst(),
            lastName: this.uLast(),
            role: this.uRole(),
            unitId: this.uRole() === 'UNIT_LEADER' ? this.uUnitId() || null : null,
            active: true,
          },
        });
        await this.queryClient.invalidate(['admin', 'users']);
      }
      this.toast.show('Zapis je uspješno dodan u postavke.', 'success');
      this.modalOpen.set(false);
      this.name.set('');
      await this.queryClient.invalidate(CATALOGS_KEY);
    } catch (err) {
      this.toast.show(errorMessage(err, 'Greška pri dodavanju.'), 'error');
    }
  }

  protected async remove(endpoint: string, id: string): Promise<void> {
    if (!window.confirm('Obrisati ovu stavku iz šifarnika?')) return;
    try {
      await apiRequest(`/catalogs/${endpoint}/${id}`, { method: 'DELETE' });
      this.toast.show('Stavka obrisana iz šifarnika.', 'warning');
      await this.queryClient.invalidate(CATALOGS_KEY);
    } catch (err) {
      this.toast.show(errorMessage(err, 'Nije moguće obrisati stavku u upotrebi.'), 'error');
    }
  }
}
