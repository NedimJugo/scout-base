import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import {
  FEE_STATUS_LABELS,
  formatDateBs,
  GENDER_LABELS,
  GUARDIAN_RELATION_LABELS,
  type FeeStatus,
  type GuardianRelation,
} from '@scout-base/shared';
import { apiRequest } from '../core/api';
import { AuthService } from '../core/auth.service';
import { QueryClient, injectQuery } from '../core/query';
import { ToastService } from '../core/toast.service';
import { MemberFormModalComponent, type EditableMemberData } from '../members/member-form-modal';
import { ButtonComponent } from '../shared/ui/button';
import { CardComponent, CardHeaderComponent } from '../shared/ui/card';
import { IconComponent, Icons } from '../shared/ui/icon';
import { PatchBadgeComponent } from '../shared/ui/patch-badge';
import { SkeletonComponent } from '../shared/ui/skeleton';
import { TopographicBgComponent } from '../shared/ui/topographic-bg';
import { UnitChipComponent } from '../shared/ui/unit-chip';

interface ProfileResponse {
  member: {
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
    categoryLabel: string;
    recommendedUnitName: string | null;
    phone: string | null;
    phoneDisplay: string;
    email: string | null;
    address: string | null;
    active: boolean;
    isHistorical: boolean;
    exitDate: string | null;
    exitReason: string | null;
    notes: string | null;
    dataProcessingConsent: boolean;
    dataProcessingConsentDate: string | null;
    photoConsent: boolean;
    photoConsentDate: string | null;
    deletedAt: string | null;
    currentUnit: { id: string; name: string; color: string; icon: string } | null;
    guardians: Array<{
      id: string;
      firstName: string;
      lastName: string;
      fullName: string;
      phone: string;
      phoneDisplay: string;
      email: string | null;
      relation: GuardianRelation;
      otherChildren: Array<{ id: string; fullName: string }>;
    }>;
    roles: Array<{ id: string; roleName: string; startDate: string | null; endDate: string | null }>;
    skills: Array<{
      id: string;
      skillId: string;
      name: string;
      color: string;
      achievedDate: string | null;
      confirmedBy: string | null;
    }>;
    progressions: Array<{
      id: string;
      levelId: string;
      name: string;
      order: number;
      color: string;
      achievedDate: string | null;
      isOverride: boolean;
    }>;
    awards: Array<{
      id: string;
      name: string;
      color: string;
      awardedDate: string | null;
      justification: string | null;
    }>;
    fees: Array<{
      id: string;
      year: number;
      amount: number;
      paidAmount: number;
      status: FeeStatus;
      paymentDate: string | null;
    }>;
  };
  catalogs: {
    allSkills: Array<{ id: string; name: string; color: string }>;
    allLevels: Array<{ id: string; name: string; order: number; color: string }>;
  };
  timeline: Array<{
    id: string;
    type: string;
    date: string;
    title: string;
    subtitle?: string;
    color: string;
  }>;
}

const SMALL_LIST_ITEM = 'flex items-center justify-between rounded-journal bg-paper px-3 py-2';

@Component({
  selector: 'app-member-profile-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    ButtonComponent,
    CardComponent,
    CardHeaderComponent,
    IconComponent,
    PatchBadgeComponent,
    SkeletonComponent,
    TopographicBgComponent,
    UnitChipComponent,
    MemberFormModalComponent,
  ],
  template: `
    @if (profile.isLoading() || !profile.data()) {
      <div class="space-y-5">
        <app-skeleton class="h-36 w-full" />
        <div class="grid gap-5 lg:grid-cols-3">
          <app-skeleton class="h-72 lg:col-span-2" />
          <app-skeleton class="h-72" />
        </div>
      </div>
    } @else {
      @let data = profile.data()!;
      @let member = data.member;
      <div class="space-y-6">
        <div class="flex items-center justify-between gap-3">
          <a routerLink="/members" class="inline-flex items-center gap-1.5 text-sm font-medium text-ink-muted hover:text-ink">
            <app-icon [img]="icons.ArrowLeft" class="h-4 w-4" />
            Nazad na spisak članova
          </a>
          <div class="flex items-center gap-2">
            @if (auth.canEdit() && !member.deletedAt) {
              <button appButton variant="secondary" size="sm" (click)="editOpen.set(true)">
                <app-icon [img]="icons.Edit3" class="h-3.5 w-3.5" /> Uredi
              </button>
              <button appButton variant="ghost" size="sm" aria-label="Arhiviraj člana" (click)="softDelete()">
                <app-icon [img]="icons.Trash2" class="h-3.5 w-3.5 text-danger" />
              </button>
            }
            @if (member.deletedAt && auth.isTroopLeaderOrAdmin()) {
              <button appButton variant="accent" size="sm" (click)="restore()">
                <app-icon [img]="icons.RotateCcw" class="h-3.5 w-3.5" /> Vrati člana
              </button>
            }
          </div>
        </div>

        <!-- Scout record book -->
        <div class="relative overflow-hidden rounded-journal border border-border bg-surface">
          <div class="h-2.5 w-full" [style.background-color]="unitColor()"></div>
          <div class="relative px-6 py-6">
            <app-topo-bg class="absolute right-0 top-0 h-full w-2/3 text-forest opacity-60" />
            <div class="relative z-10 flex flex-wrap items-start justify-between gap-4">
              <div class="flex items-start gap-4">
                <div
                  class="flex h-16 w-16 shrink-0 items-center justify-center rounded-journal border-2 font-display text-2xl font-bold text-[#F4EFE4]"
                  [style.background-color]="unitColor()"
                  [style.border-color]="unitColor() + '99'"
                >
                  {{ member.firstName.charAt(0) }}{{ member.lastName.charAt(0) }}
                </div>
                <div>
                  <p class="font-mono text-[10px] uppercase tracking-[0.2em] text-olive">Izviđačka knjižica</p>
                  <h1 class="font-display text-2xl font-bold text-ink sm:text-3xl">
                    {{ member.fullName }}
                    @if (member.nickname) {
                      <span class="ml-2 text-lg font-normal text-ink-muted">„{{ member.nickname }}“</span>
                    }
                  </h1>
                  <div class="mt-2 flex flex-wrap items-center gap-2">
                    <app-unit-chip
                      [name]="member.currentUnit?.name"
                      [color]="member.currentUnit?.color"
                      [icon]="member.currentUnit?.icon"
                      size="md"
                    />
                    <span class="rounded-sm border border-border bg-paper px-2.5 py-1 text-xs font-semibold text-ink">
                      {{ member.categoryLabel }}
                    </span>
                    <span
                      [class]="
                        'rounded-sm px-2.5 py-1 text-xs font-semibold ' +
                        (member.active ? 'bg-[var(--color-success-bg)] text-success' : 'bg-paper text-ink-muted border border-border')
                      "
                    >
                      {{ member.active ? 'Aktivan član' : 'Neaktivan / Historijski' }}
                    </span>
                  </div>
                </div>
              </div>

              <div class="grid grid-cols-2 gap-x-6 gap-y-2 text-xs">
                <div>
                  <span class="text-ink-muted">Starost</span>
                  <p class="font-semibold tabular-nums text-ink">{{ member.ageText }}</p>
                </div>
                <div>
                  <span class="text-ink-muted">Datum rođenja</span>
                  <p class="font-mono font-semibold tabular-nums text-ink">{{ formatDate(member.dateOfBirth) }}</p>
                </div>
                <div>
                  <span class="text-ink-muted">Datum učlanjenja</span>
                  <p class="font-mono font-semibold tabular-nums text-ink">{{ formatDate(member.joinDate) }}</p>
                </div>
                <div>
                  <span class="text-ink-muted">Spol</span>
                  <p class="font-semibold text-ink">{{ genderLabels[member.gender] }}</p>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div class="grid gap-6 lg:grid-cols-3">
          <!-- Left: LZV, skills, timeline -->
          <div class="space-y-6 lg:col-span-2">
            <app-card>
              <app-card-header
                heading="LZV napredak (Letovi, Zvijezde, Vitez)"
                [subtitle]="'Stečeno ' + member.progressions.length + ' od ' + data.catalogs.allLevels.length + ' nivoa'"
              >
                <span cardAction class="font-mono text-sm font-bold tabular-nums text-rust">{{ lzvProgressPct() }}%</span>
              </app-card-header>
              <div class="mb-5 h-2.5 w-full overflow-hidden rounded-full bg-paper border border-border">
                <div class="h-full rounded-full bg-rust transition-all" [style.width.%]="lzvProgressPct()"></div>
              </div>
              <div class="grid grid-cols-3 gap-4 sm:grid-cols-4 md:grid-cols-7">
                @for (lvl of data.catalogs.allLevels; track lvl.id) {
                  @let earned = earnedLevels().get(lvl.id);
                  <app-patch-badge
                    [name]="lvl.name"
                    shape="circle"
                    [color]="lvl.color"
                    [earned]="!!earned"
                    [date]="earned?.achievedDate"
                    [animate]="!!earned"
                    size="sm"
                  />
                }
              </div>
            </app-card>

            <app-card>
              <app-card-header
                heading="Vještarstva (našivke)"
                [subtitle]="'Osvojeno ' + member.skills.length + ' od ' + data.catalogs.allSkills.length + ' vještarstava'"
              >
                <a cardAction routerLink="/achievements" class="text-xs font-semibold text-rust hover:underline">Dodijeli vještarstvo →</a>
              </app-card-header>
              <div class="grid grid-cols-3 gap-5 sm:grid-cols-4 md:grid-cols-5">
                @for (sk of data.catalogs.allSkills; track sk.id) {
                  @let earned = earnedSkills().get(sk.id);
                  <app-patch-badge
                    [name]="sk.name"
                    shape="hexagon"
                    [color]="sk.color"
                    [earned]="!!earned"
                    [date]="earned?.achievedDate"
                    [animate]="!!earned"
                  />
                }
              </div>
            </app-card>

            <app-card>
              <app-card-header
                heading="Izviđački put (hronologija)"
                subtitle="Učlanjenje, vodovi, aktivnosti, vještarstva, LZV, funkcije i priznanja"
              />
              @if (data.timeline.length === 0) {
                <p class="text-sm text-ink-muted">Još nema zabilježenih događaja na putu ovog člana.</p>
              } @else {
                <ol class="relative ml-3 border-l-2 border-dashed border-border-strong pl-6 space-y-5">
                  @for (ev of data.timeline; track ev.id) {
                    <li class="relative">
                      <span
                        class="absolute -left-[31px] top-1 h-3.5 w-3.5 rounded-full border-2 border-surface"
                        [style.background-color]="ev.color"
                      ></span>
                      <p class="font-mono text-xs tabular-nums text-ink-muted">{{ formatDate(ev.date) }}</p>
                      <p class="text-sm font-semibold text-ink">{{ ev.title }}</p>
                      @if (ev.subtitle) {
                        <p class="text-xs text-ink-muted">{{ ev.subtitle }}</p>
                      }
                    </li>
                  }
                </ol>
              }
            </app-card>
          </div>

          <!-- Right: contacts, awards, fees, roles -->
          <div class="space-y-6">
            <app-card>
              <app-card-header heading="Kontakt i roditelji" />
              <div class="space-y-3 text-sm">
                <div class="flex items-center gap-2.5">
                  <app-icon [img]="icons.Phone" class="h-4 w-4 text-forest" />
                  <span class="font-mono tabular-nums">{{ member.phoneDisplay }}</span>
                </div>
                @if (auth.canViewContacts() && member.email) {
                  <div class="flex items-center gap-2.5">
                    <app-icon [img]="icons.Mail" class="h-4 w-4 text-forest" />
                    <span>{{ member.email }}</span>
                  </div>
                }
                @if (auth.canViewContacts() && member.address) {
                  <div class="flex items-center gap-2.5">
                    <app-icon [img]="icons.MapPin" class="h-4 w-4 text-forest" />
                    <span>{{ member.address }}</span>
                  </div>
                }

                <div class="border-t border-border pt-3">
                  <p class="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-ink-muted">
                    <app-icon [img]="icons.Users" class="h-3.5 w-3.5" /> Roditelji / Staratelji
                  </p>
                  @if (!auth.canViewContacts()) {
                    <p class="text-xs text-ink-muted">Kontakti roditelja su skriveni za vašu ulogu.</p>
                  } @else if (member.guardians.length === 0) {
                    <p class="text-xs text-ink-muted">Nije unesen nijedan roditelj/staratelj.</p>
                  } @else {
                    <ul class="space-y-2.5">
                      @for (g of member.guardians; track g.id) {
                        <li class="rounded-journal bg-paper p-2.5 text-xs">
                          <p class="font-semibold text-ink">
                            {{ g.fullName }}
                            <span class="font-normal text-ink-muted">({{ relationLabels[g.relation] }})</span>
                          </p>
                          <p class="mt-0.5 font-mono tabular-nums text-forest">{{ g.phoneDisplay }}</p>
                          @if (g.otherChildren.length > 0) {
                            <p class="mt-1 text-[11px] text-ink-muted">
                              Braća/sestre u odredu:
                              @for (ch of g.otherChildren; track ch.id; let first = $first) {
                                @if (!first) {
                                  ,
                                }
                                <a [routerLink]="['/members', ch.id]" class="text-rust hover:underline">{{ ch.fullName }}</a>
                              }
                            </p>
                          }
                        </li>
                      }
                    </ul>
                  }
                </div>

                <div class="border-t border-border pt-3 space-y-1.5 text-xs">
                  <p class="flex items-center gap-1.5 font-semibold uppercase tracking-wide text-forest">
                    <app-icon [img]="icons.ShieldCheck" class="h-3.5 w-3.5" /> Saglasnosti
                  </p>
                  <p>
                    Obrada podataka:
                    <strong [class]="member.dataProcessingConsent ? 'text-success' : 'text-danger'">
                      {{ member.dataProcessingConsent ? 'DA' : 'NE' }}
                    </strong>
                    {{ member.dataProcessingConsentDate ? '(' + formatDate(member.dataProcessingConsentDate) + ')' : '' }}
                  </p>
                  <p>
                    Fotografisanje:
                    <strong [class]="member.photoConsent ? 'text-success' : 'text-danger'">
                      {{ member.photoConsent ? 'DA' : 'NE' }}
                    </strong>
                    {{ member.photoConsentDate ? '(' + formatDate(member.photoConsentDate) + ')' : '' }}
                  </p>
                </div>
              </div>
            </app-card>

            <app-card>
              <app-card-header heading="Priznanja i odlikovanja" />
              @if (member.awards.length === 0) {
                <p class="text-xs text-ink-muted">Nema evidentiranih priznanja.</p>
              } @else {
                <ul class="space-y-2.5">
                  @for (aw of member.awards; track aw.id) {
                    <li class="flex items-start gap-2.5 rounded-journal border border-border bg-paper p-2.5 text-xs">
                      <app-icon [img]="icons.Award" class="mt-0.5 h-4 w-4 shrink-0" [style.color]="aw.color" />
                      <div>
                        <p class="font-semibold text-ink">{{ aw.name }}</p>
                        <p class="font-mono text-[11px] tabular-nums text-ink-muted">{{ formatDate(aw.awardedDate) }}</p>
                        @if (aw.justification) {
                          <p class="mt-1 text-ink-muted">{{ aw.justification }}</p>
                        }
                      </div>
                    </li>
                  }
                </ul>
              }
            </app-card>

            <app-card>
              <app-card-header heading="Status članarine">
                <a cardAction routerLink="/fees" class="text-xs font-semibold text-rust hover:underline">Uredi →</a>
              </app-card-header>
              @if (member.fees.length === 0) {
                <p class="text-xs text-ink-muted">Nema evidentiranih uplata članarine.</p>
              } @else {
                <ul class="space-y-2">
                  @for (f of member.fees; track f.id) {
                    <li class="${SMALL_LIST_ITEM} text-xs">
                      <span class="inline-flex items-center gap-1.5 font-mono font-semibold tabular-nums">
                        <app-icon [img]="icons.Coins" class="h-3.5 w-3.5 text-olive" /> {{ f.year }}.
                      </span>
                      <span class="tabular-nums text-ink-muted">{{ f.paidAmount.toFixed(2) }} / {{ f.amount.toFixed(2) }} KM</span>
                      <span [class]="'rounded-sm px-2 py-0.5 font-semibold ' + feeClass(f.status)">{{ feeLabels[f.status] }}</span>
                    </li>
                  }
                </ul>
              }
            </app-card>

            <app-card>
              <app-card-header heading="Historija funkcija" />
              @if (member.roles.length === 0) {
                <p class="text-xs text-ink-muted">Član još nije obavljao formalne funkcije.</p>
              } @else {
                <ul class="space-y-2 text-xs">
                  @for (r of member.roles; track r.id) {
                    <li class="${SMALL_LIST_ITEM}">
                      <span class="font-semibold text-ink">{{ r.roleName }}</span>
                      <span class="inline-flex items-center gap-1 font-mono tabular-nums text-ink-muted">
                        <app-icon [img]="icons.Calendar" class="h-3 w-3" />
                        {{ formatDate(r.startDate) }} – {{ r.endDate ? formatDate(r.endDate) : 'danas' }}
                      </span>
                    </li>
                  }
                </ul>
              }
            </app-card>
          </div>
        </div>
      </div>

      <app-member-form-modal [open]="editOpen()" (closed)="editOpen.set(false)" (saved)="reload()" [member]="editable()" />
    }
  `,
})
export class MemberProfilePage {
  /** Route parameter :id (withComponentInputBinding). */
  readonly id = input.required<string>();

  protected readonly auth = inject(AuthService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  private readonly queryClient = inject(QueryClient);

  protected readonly icons = Icons;
  protected readonly formatDate = formatDateBs;
  protected readonly genderLabels = GENDER_LABELS;
  protected readonly relationLabels = GUARDIAN_RELATION_LABELS;
  protected readonly feeLabels = FEE_STATUS_LABELS;
  protected readonly editOpen = signal(false);

  protected readonly profile = injectQuery(() => {
    const id = this.id();
    return {
      key: ['member', id],
      fn: () => apiRequest<ProfileResponse>(`/members/${id}`),
      enabled: Boolean(id),
    };
  });

  private readonly member = computed(() => this.profile.data()?.member);
  protected readonly unitColor = computed(() => this.member()?.currentUnit?.color ?? '#1F3D2B');
  protected readonly earnedSkills = computed(
    () => new Map((this.member()?.skills ?? []).map((s) => [s.skillId, s]))
  );
  protected readonly earnedLevels = computed(
    () => new Map((this.member()?.progressions ?? []).map((p) => [p.levelId, p]))
  );
  protected readonly lzvProgressPct = computed(() => {
    const total = this.profile.data()?.catalogs.allLevels.length ?? 0;
    const earned = this.member()?.progressions.length ?? 0;
    return total ? Math.round((earned / total) * 100) : 0;
  });

  protected readonly editable = computed<EditableMemberData | null>(() => {
    const m = this.member();
    if (!m) return null;
    return {
      id: m.id,
      firstName: m.firstName,
      lastName: m.lastName,
      nickname: m.nickname,
      gender: m.gender,
      dateOfBirth: m.dateOfBirth,
      joinDate: m.joinDate,
      phone: m.phone,
      email: m.email,
      address: m.address,
      active: m.active,
      exitDate: m.exitDate,
      exitReason: m.exitReason,
      notes: m.notes,
      unitId: m.currentUnit?.id ?? null,
      dataProcessingConsent: m.dataProcessingConsent,
      dataProcessingConsentDate: m.dataProcessingConsentDate,
      photoConsent: m.photoConsent,
      photoConsentDate: m.photoConsentDate,
      guardians: m.guardians,
    };
  });

  protected feeClass(status: FeeStatus): string {
    return status === 'PAID'
      ? 'bg-[var(--color-success-bg)] text-success'
      : status === 'PARTIAL'
        ? 'bg-[var(--color-warning-bg)] text-warning'
        : 'bg-[var(--color-danger-bg)] text-danger';
  }

  protected reload(): void {
    void this.queryClient.invalidate(['member', this.id()]);
  }

  protected async softDelete(): Promise<void> {
    const m = this.member();
    if (!m || !window.confirm(`Arhivirati (soft delete) člana ${m.fullName}?`)) return;
    await apiRequest(`/members/${m.id}`, { method: 'DELETE' });
    this.toast.show(`Član ${m.fullName} je arhiviran.`, 'warning', 'ARHIVIRANO');
    await this.router.navigate(['/members']);
  }

  protected async restore(): Promise<void> {
    const m = this.member();
    if (!m) return;
    await apiRequest(`/members/${m.id}/restore`, { method: 'POST' });
    this.toast.show(`Član ${m.fullName} je vraćen u evidenciju.`, 'success');
    await this.queryClient.invalidate(['member', this.id()]);
  }
}
