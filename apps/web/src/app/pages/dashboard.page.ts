import { ChangeDetectionStrategy, Component, computed } from '@angular/core';
import { RouterLink } from '@angular/router';
import { formatDateBs } from '@scout-base/shared';
import { apiRequest } from '../core/api';
import { injectQuery } from '../core/query';
import { CardComponent, CardHeaderComponent } from '../shared/ui/card';
import { ChartComponent, type ChartDatum } from '../shared/ui/chart';
import { IconComponent, Icons } from '../shared/ui/icon';
import { SkeletonComponent } from '../shared/ui/skeleton';
import { TopographicBgComponent } from '../shared/ui/topographic-bg';
import { UnitChipComponent } from '../shared/ui/unit-chip';

interface DashboardData {
  kpis: {
    activeMembers: number;
    inactiveMembers: number;
    totalMembers: number;
    activitiesCount: number;
    unpaidFeesCount: number;
    totalCollectedThisYear: number;
    currentYear: number;
  };
  byUnit: Array<{ id: string | null; name: string; color: string; icon: string; count: number }>;
  byCategory: Array<{ code: string; label: string; count: number }>;
  recentActivities: Array<{
    id: string;
    name: string;
    typeName: string;
    typeColor: string;
    startDate: string | null;
    location: string | null;
    participantCount: number;
  }>;
  birthdaysThisWeek: Array<{
    id: string;
    fullName: string;
    unitName: string | null;
    birthdayDate: string;
    daysUntil: number;
    turningAge: number;
  }>;
  upcomingTransitions: Array<{
    id: string;
    fullName: string;
    currentCategory: string;
    nextCategory: string;
    nextDefaultUnit: string | null;
    transitionDate: string;
    daysUntil: number;
  }>;
  unpaidFees: Array<{ id: string; fullName: string; unitName: string | null; status: string }>;
  inactiveSixMonths: Array<{
    id: string;
    fullName: string;
    unitName: string | null;
    lastActivityDate: string | null;
  }>;
  inactiveSixMonthsTotal: number;
}

const CATEGORY_COLORS = ['#D4A017', '#8C5327', '#2F6F73', '#1F3D2B', '#6B7F4E', '#9C8F78'];
const KPI_LABEL = 'text-xs font-semibold uppercase tracking-wide text-ink-muted';
const KPI_VALUE = 'mt-1 font-display text-3xl font-bold tabular-nums';
const LINK_ACTION = 'text-xs font-semibold text-rust hover:underline';

@Component({
  selector: 'app-dashboard-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    CardComponent,
    CardHeaderComponent,
    ChartComponent,
    IconComponent,
    SkeletonComponent,
    TopographicBgComponent,
    UnitChipComponent,
  ],
  template: `
    @if (query.isLoading() || !query.data()) {
      <div class="space-y-6">
        <app-skeleton class="h-28 w-full" />
        <div class="grid grid-cols-2 gap-4 lg:grid-cols-4">
          @for (i of [1, 2, 3, 4]; track i) {
            <app-skeleton class="h-24 w-full" />
          }
        </div>
        <div class="grid gap-6 lg:grid-cols-2">
          <app-skeleton class="h-72 w-full" />
          <app-skeleton class="h-72 w-full" />
        </div>
      </div>
    } @else {
      @let data = query.data()!;
      <div class="space-y-6">
        <!-- Welcome banner -->
        <div class="relative overflow-hidden rounded-journal border border-border bg-forest px-6 py-6 text-[#F4EFE4]">
          <app-topo-bg class="absolute inset-0 h-full w-full text-[#F4EFE4]" />
          <div class="relative z-10 flex flex-wrap items-center justify-between gap-4">
            <div>
              <p class="font-mono text-[11px] uppercase tracking-[0.18em] text-[#E59776]">Terenski pregled · {{ today }}</p>
              <h1 class="mt-1 font-display text-2xl font-bold sm:text-3xl">Dnevnik izviđačkog odreda</h1>
              <p class="mt-1 text-sm text-[#F4EFE4]/80">
                Stanje članstva, vodova, predstojećih prelazaka, članarina i terenskih aktivnosti.
              </p>
            </div>
            <div class="flex flex-wrap gap-2">
              <a
                routerLink="/members"
                class="inline-flex items-center gap-2 rounded-journal bg-rust px-4 py-2 text-sm font-medium text-[#FBF8F1] hover:bg-rust-hover"
              >
                <app-icon [img]="icons.Users" class="h-4 w-4" />
                Evidencija članova
              </a>
              <a
                routerLink="/reports"
                class="inline-flex items-center gap-2 rounded-journal border border-[#F4EFE4]/30 bg-white/10 px-4 py-2 text-sm font-medium text-[#F4EFE4] hover:bg-white/20"
              >
                Izvještaji
                <app-icon [img]="icons.ArrowRight" class="h-4 w-4" />
              </a>
            </div>
          </div>
        </div>

        <!-- KPI cards -->
        <div class="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <app-card class="border-l-4 border-l-forest">
            <div class="flex items-start justify-between">
              <div>
                <p class="${KPI_LABEL}">Aktivni članovi</p>
                <p class="${KPI_VALUE} text-ink">{{ data.kpis.activeMembers }}</p>
                <p class="mt-1 text-xs text-ink-muted tabular-nums">
                  Ukupno u evidenciji: {{ data.kpis.totalMembers }} ({{ data.kpis.inactiveMembers }} neaktivnih)
                </p>
              </div>
              <app-icon [img]="icons.Users" class="h-5 w-5 text-forest" />
            </div>
          </app-card>

          <app-card class="border-l-4 border-l-rust">
            <div class="flex items-start justify-between">
              <div>
                <p class="${KPI_LABEL}">Neplaćene članarine ({{ data.kpis.currentYear }})</p>
                <p class="${KPI_VALUE} text-rust">{{ data.kpis.unpaidFeesCount }}</p>
                <p class="mt-1 text-xs text-ink-muted tabular-nums">
                  Uplaćeno ove god.: {{ data.kpis.totalCollectedThisYear.toFixed(2) }} KM
                </p>
              </div>
              <app-icon [img]="icons.Coins" class="h-5 w-5 text-rust" />
            </div>
          </app-card>

          <app-card class="border-l-4 border-l-olive">
            <div class="flex items-start justify-between">
              <div>
                <p class="${KPI_LABEL}">Rođendani ove sedmice</p>
                <p class="${KPI_VALUE} text-ink">{{ data.birthdaysThisWeek.length }}</p>
                <p class="mt-1 text-xs text-ink-muted">Prelasci u viši vod (90 dana): {{ data.upcomingTransitions.length }}</p>
              </div>
              <app-icon [img]="icons.Cake" class="h-5 w-5 text-olive" />
            </div>
          </app-card>

          <app-card class="border-l-4 border-l-warning">
            <div class="flex items-start justify-between">
              <div>
                <p class="${KPI_LABEL}">Bez aktivnosti (6 mj.)</p>
                <p class="${KPI_VALUE} text-warning">{{ data.inactiveSixMonthsTotal }}</p>
                <p class="mt-1 text-xs text-ink-muted">Aktivni članovi bez učešća</p>
              </div>
              <app-icon [img]="icons.UserMinus" class="h-5 w-5 text-warning" />
            </div>
          </app-card>
        </div>

        <!-- Charts -->
        <div class="grid gap-6 lg:grid-cols-2">
          <app-card>
            <app-card-header
              heading="Raspodjela aktivnih članova po vodovima"
              subtitle="Trenutni broj članova po svakom vodu odreda"
            />
            <div class="h-64 w-full">
              <app-chart type="bar" [data]="unitChart()" seriesName="Članovi" />
            </div>
          </app-card>

          <app-card>
            <app-card-header
              heading="Raspodjela po izviđačkim kategorijama"
              subtitle="Računato automatski po godinama starosti"
            />
            <div class="grid items-center gap-4 sm:grid-cols-2">
              <div class="h-56 w-full">
                <app-chart
                  type="pie"
                  [data]="categoryChart()"
                  [colors]="categoryColors"
                  [innerRadius]="45"
                  [outerRadius]="80"
                  [paddingAngle]="2"
                  seriesName="Članovi"
                />
              </div>
              <ul class="space-y-2 text-sm">
                @for (cat of data.byCategory; track cat.code; let idx = $index) {
                  <li class="flex items-center justify-between gap-2">
                    <span class="flex items-center gap-2 text-ink">
                      <span class="h-3 w-3 rounded-sm shrink-0" [style.background-color]="categoryColor(idx)"></span>
                      {{ cat.label }}
                    </span>
                    <span class="font-mono font-semibold tabular-nums text-ink">{{ cat.count }}</span>
                  </li>
                }
              </ul>
            </div>
          </app-card>
        </div>

        <!-- Operational overviews -->
        <div class="grid gap-6 lg:grid-cols-2 xl:grid-cols-3">
          <app-card>
            <app-card-header heading="Nedavne aktivnosti">
              <a cardAction routerLink="/activities" class="${LINK_ACTION}">Sve aktivnosti →</a>
            </app-card-header>
            @if (data.recentActivities.length === 0) {
              <p class="text-sm text-ink-muted">Još nema unesenih aktivnosti.</p>
            } @else {
              <ul class="divide-y divide-border">
                @for (act of data.recentActivities; track act.id) {
                  <li class="flex items-center justify-between gap-3 py-2.5">
                    <div class="min-w-0">
                      <a
                        routerLink="/activities"
                        [queryParams]="{ selected: act.id }"
                        class="block truncate text-sm font-semibold text-ink hover:text-rust"
                      >
                        {{ act.name }}
                      </a>
                      <p class="text-xs text-ink-muted">
                        {{ act.typeName }}{{ act.location ? ' · ' + act.location : '' }} ·
                        <span class="tabular-nums">{{ formatDate(act.startDate) }}</span>
                      </p>
                    </div>
                    <span class="inline-flex shrink-0 items-center gap-1 rounded-sm border border-border bg-paper px-2 py-0.5 font-mono text-xs tabular-nums">
                      <app-icon [img]="icons.Tent" class="h-3 w-3 text-forest" />
                      {{ act.participantCount }}
                    </span>
                  </li>
                }
              </ul>
            }
          </app-card>

          <app-card>
            <app-card-header
              heading="Rođendani i prelasci u viši vod"
              subtitle="Rođendani (7 dana) i promjene kategorije (90 dana)"
            />
            <div class="space-y-4">
              <div>
                <p class="mb-1.5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-olive">
                  <app-icon [img]="icons.Cake" class="h-3.5 w-3.5" /> Rođendani ove sedmice
                </p>
                @if (data.birthdaysThisWeek.length === 0) {
                  <p class="text-xs text-ink-muted">Nema rođendana u narednih 7 dana.</p>
                } @else {
                  <ul class="space-y-1.5">
                    @for (b of data.birthdaysThisWeek; track b.id) {
                      <li class="flex items-center justify-between text-sm">
                        <a [routerLink]="['/members', b.id]" class="font-medium text-ink hover:text-rust">{{ b.fullName }}</a>
                        <span class="font-mono text-xs tabular-nums text-ink-muted">
                          {{ formatDate(b.birthdayDate) }} ({{ b.turningAge }} god.)
                        </span>
                      </li>
                    }
                  </ul>
                }
              </div>

              <div class="border-t border-border pt-3">
                <p class="mb-1.5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-rust">
                  <app-icon [img]="icons.TrendingUp" class="h-3.5 w-3.5" /> Skori prelasci u novu kategoriju
                </p>
                @if (data.upcomingTransitions.length === 0) {
                  <p class="text-xs text-ink-muted">Nema najavljenih prelazaka u narednih 90 dana.</p>
                } @else {
                  <ul class="space-y-2">
                    @for (t of data.upcomingTransitions.slice(0, 5); track t.id) {
                      <li class="rounded-journal bg-paper px-2.5 py-2 text-xs">
                        <div class="flex items-center justify-between gap-2">
                          <a [routerLink]="['/members', t.id]" class="font-semibold text-ink hover:text-rust">{{ t.fullName }}</a>
                          <span class="font-mono tabular-nums text-ink-muted">za {{ t.daysUntil }} d.</span>
                        </div>
                        <p class="mt-0.5 text-ink-muted">
                          {{ t.currentCategory }} → <strong class="text-forest">{{ t.nextCategory }}</strong>
                          {{ t.nextDefaultUnit ? '(' + t.nextDefaultUnit + ')' : '' }}
                        </p>
                      </li>
                    }
                  </ul>
                }
              </div>
            </div>
          </app-card>

          <app-card>
            <app-card-header heading="Pažnja: članarine i pasivnost">
              <a cardAction routerLink="/fees" class="${LINK_ACTION}">Članarine →</a>
            </app-card-header>
            <div class="space-y-4">
              <div>
                <p class="mb-1.5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-danger">
                  <app-icon [img]="icons.Coins" class="h-3.5 w-3.5" /> Neplaćena članarina ({{ data.kpis.currentYear }})
                </p>
                @if (data.unpaidFees.length === 0) {
                  <p class="text-xs text-success">Svi aktivni članovi su izmirili članarinu.</p>
                } @else {
                  <ul class="space-y-1.5">
                    @for (u of data.unpaidFees.slice(0, 5); track u.id) {
                      <li class="flex items-center justify-between gap-2 text-sm">
                        <a [routerLink]="['/members', u.id]" class="truncate font-medium text-ink hover:text-rust">{{ u.fullName }}</a>
                        <app-unit-chip [name]="u.unitName" />
                      </li>
                    }
                  </ul>
                }
              </div>

              <div class="border-t border-border pt-3">
                <p class="mb-1.5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-warning">
                  <app-icon [img]="icons.Compass" class="h-3.5 w-3.5" /> Bez aktivnosti u zadnjih 6 mjeseci
                </p>
                @if (data.inactiveSixMonths.length === 0) {
                  <p class="text-xs text-success">Svi aktivni članovi su učestvovali na aktivnostima.</p>
                } @else {
                  <ul class="space-y-1.5">
                    @for (m of data.inactiveSixMonths.slice(0, 5); track m.id) {
                      <li class="flex items-center justify-between gap-2 text-xs">
                        <a [routerLink]="['/members', m.id]" class="truncate font-medium text-ink hover:text-rust">{{ m.fullName }}</a>
                        <span class="shrink-0 font-mono text-ink-muted">
                          {{ m.lastActivityDate ? formatDate(m.lastActivityDate) : 'Nikad' }}
                        </span>
                      </li>
                    }
                  </ul>
                }
              </div>
            </div>
          </app-card>
        </div>
      </div>
    }
  `,
})
export class DashboardPage {
  protected readonly icons = Icons;
  protected readonly formatDate = formatDateBs;
  protected readonly today = formatDateBs(new Date());
  protected readonly categoryColors = CATEGORY_COLORS;

  protected readonly query = injectQuery(() => ({
    key: ['dashboard'],
    fn: () => apiRequest<DashboardData>('/dashboard'),
  }));

  protected readonly unitChart = computed<ChartDatum[]>(() =>
    (this.query.data()?.byUnit ?? []).map((u) => ({ name: u.name, value: u.count, color: u.color }))
  );
  protected readonly categoryChart = computed<ChartDatum[]>(() =>
    (this.query.data()?.byCategory ?? []).map((c) => ({ name: c.label, value: c.count }))
  );

  protected categoryColor(idx: number): string {
    return CATEGORY_COLORS[idx % CATEGORY_COLORS.length] ?? '#1F3D2B';
  }
}
