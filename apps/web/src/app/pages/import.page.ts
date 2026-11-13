import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { formatDateBs } from '@scout-base/shared';
import { apiRequest, errorMessage } from '../core/api';
import { ToastService } from '../core/toast.service';
import { ButtonComponent } from '../shared/ui/button';
import { CardComponent, CardHeaderComponent } from '../shared/ui/card';
import { IconComponent, Icons } from '../shared/ui/icon';
import { TopographicBgComponent } from '../shared/ui/topographic-bg';

interface ImportReviewItem {
  sheet: string;
  row: number;
  subject: string;
  reason: string;
  severity: 'warning' | 'error' | 'info';
}

interface ImportSummary {
  dryRun: boolean;
  counts: {
    membersImported: number;
    historicalMembersCreated: number;
    guardiansLinked: number;
    activitiesImported: number;
    participationsImported: number;
    skillsImported: number;
    memberSkillsImported: number;
    progressionLevelsImported: number;
    memberProgressionsImported: number;
    awardsImported: number;
    memberAwardsImported: number;
    rolesImported: number;
    skipped: number;
    flaggedForReview: number;
  };
  flaggedItems: ImportReviewItem[];
  previewMembers: Array<{
    legacyExcelId: number | null;
    fullName: string;
    dateOfBirth: string | null;
    phone: string | null;
    unitName: string | null;
    active: boolean;
    isHistorical: boolean;
  }>;
}

@Component({
  selector: 'app-import-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ButtonComponent, CardComponent, CardHeaderComponent, IconComponent, TopographicBgComponent],
  template: `
    <div class="space-y-6">
      <div>
        <p class="font-mono text-[11px] uppercase tracking-widest text-olive">Poglavlje 07</p>
        <h1 class="font-display text-2xl font-bold text-ink">Jednokratni import iz Excela (Scout_Base.xlsx)</h1>
        <p class="text-sm text-ink-muted">
          Parsira svih 11 sheetova, razdvaja spojene stringove (vještarstva, LZV, priznanja s datumima), normalizuje BiH
          telefone, ispravlja greške i izdvaja nejasne redove za ručnu provjeru.
        </p>
      </div>

      <app-card class="relative overflow-hidden">
        <app-topo-bg class="absolute inset-0 h-full w-full text-forest opacity-40" />
        <div class="relative z-10 flex flex-col items-center justify-center rounded-journal border-2 border-dashed border-border-strong bg-paper/80 px-6 py-10 text-center">
          <app-icon [img]="icons.FileSpreadsheet" class="h-12 w-12 text-forest" />
          <p class="mt-3 font-display text-lg font-bold text-ink">{{ file()?.name ?? 'Odaberite Scout_Base.xlsx fajl' }}</p>
          <p class="mt-1 text-xs text-ink-muted">
            Prvo pokrenite „Analiziraj (Dry-Run)“ bez izmjena u bazi, a zatim potvrdite konačni import.
          </p>
          <div class="mt-5 flex flex-wrap justify-center gap-3">
            <label class="inline-flex cursor-pointer items-center gap-2 rounded-journal border border-border bg-surface px-4 py-2 text-sm font-medium text-ink hover:bg-surface-hover">
              <app-icon [img]="icons.Upload" class="h-4 w-4" />
              Izaberi .xlsx fajl
              <input type="file" accept=".xlsx" (change)="pickFile($event)" class="hidden" />
            </label>
            @if (file()) {
              <button appButton variant="primary" [loading]="loading()" (click)="run('preview')">1. Analiziraj (Dry-Run)</button>
              <button appButton variant="accent" [loading]="loading()" (click)="run('commit')">2. Potvrdi i uvezi u bazu</button>
            }
          </div>
        </div>
      </app-card>

      @if (summary(); as s) {
        <div class="space-y-6">
          <app-card>
            <app-card-header
              [heading]="s.dryRun ? 'Rezultat analize (Dry-Run — baza nije mijenjana)' : 'Konačni izvještaj importa u bazu'"
              subtitle="Pregled broja prepoznatih zapisa i stavki označenih za ručnu provjeru"
            />
            <div class="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">
              @for (stat of stats(); track stat.label) {
                <div class="rounded-journal border border-border bg-paper p-3">
                  <p class="text-[11px] font-semibold uppercase text-ink-muted">{{ stat.label }}</p>
                  <p [class]="'mt-1 font-display text-xl font-bold tabular-nums ' + stat.tone">{{ stat.val }}</p>
                </div>
              }
            </div>
          </app-card>

          <app-card>
            <app-card-header
              [heading]="'Stavke za ručnu provjeru (' + s.flaggedItems.length + ')'"
              subtitle="Sistem nikad ne pogađa dvosmislena ili pogrešno napisana imena (npr. Amra vs Amna s istim prezimenom) niti neispravne brojeve telefona."
            />
            @if (s.flaggedItems.length === 0) {
              <p class="flex items-center gap-2 text-sm text-success">
                <app-icon [img]="icons.CheckCircle2" class="h-4 w-4" /> Nema pronađenih grešaka ni upozorenja!
              </p>
            } @else {
              <div class="max-h-96 overflow-y-auto divide-y divide-border">
                @for (item of s.flaggedItems; track $index) {
                  <div class="flex items-start gap-3 py-2.5 text-sm">
                    @switch (item.severity) {
                      @case ('error') {
                        <app-icon [img]="icons.XCircle" class="mt-0.5 h-4 w-4 shrink-0 text-danger" />
                      }
                      @case ('warning') {
                        <app-icon [img]="icons.AlertTriangle" class="mt-0.5 h-4 w-4 shrink-0 text-warning" />
                      }
                      @default {
                        <app-icon [img]="icons.Info" class="mt-0.5 h-4 w-4 shrink-0 text-info" />
                      }
                    }
                    <div class="min-w-0 flex-1">
                      <div class="flex flex-wrap items-center gap-2">
                        <span class="rounded-sm bg-paper border border-border px-1.5 py-0.5 font-mono text-[10px]">
                          {{ item.sheet }} · red {{ item.row }}
                        </span>
                        <span class="font-semibold text-ink">{{ item.subject }}</span>
                      </div>
                      <p class="mt-0.5 text-xs text-ink-muted">{{ item.reason }}</p>
                    </div>
                  </div>
                }
              </div>
            }
          </app-card>

          @if (s.previewMembers.length > 0) {
            <app-card>
              <app-card-header heading="Pregled prvih 25 parsiranih članova" />
              <div class="overflow-x-auto">
                <table class="w-full text-left text-xs">
                  <thead class="border-b border-border text-ink-muted uppercase">
                    <tr>
                      <th class="py-2 pr-3">Excel ID</th>
                      <th class="py-2 pr-3">Ime i prezime</th>
                      <th class="py-2 pr-3">Datum rođenja</th>
                      <th class="py-2 pr-3">Normalizovani tel.</th>
                      <th class="py-2 pr-3">Vod</th>
                      <th class="py-2">Status</th>
                    </tr>
                  </thead>
                  <tbody class="divide-y divide-border">
                    @for (m of s.previewMembers; track $index) {
                      <tr>
                        <td class="py-2 pr-3 font-mono">{{ m.legacyExcelId ?? '—' }}</td>
                        <td class="py-2 pr-3 font-semibold text-ink">{{ m.fullName }}</td>
                        <td class="py-2 pr-3 font-mono">{{ formatDate(m.dateOfBirth) }}</td>
                        <td class="py-2 pr-3 font-mono">{{ m.phone ?? '—' }}</td>
                        <td class="py-2 pr-3">{{ m.unitName ?? 'Bez voda' }}</td>
                        <td class="py-2">{{ m.active ? 'Aktivan' : 'Neaktivan' }}</td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            </app-card>
          }
        </div>
      }
    </div>
  `,
})
export class ImportPage {
  private readonly toast = inject(ToastService);
  protected readonly icons = Icons;
  protected readonly formatDate = formatDateBs;

  protected readonly file = signal<File | null>(null);
  protected readonly loading = signal(false);
  protected readonly summary = signal<ImportSummary | null>(null);

  protected readonly stats = computed(() => {
    const s = this.summary();
    if (!s) return [];
    const c = s.counts;
    return [
      { label: 'Članovi', val: c.membersImported, tone: 'text-forest' },
      { label: 'Historijski (PO)', val: c.historicalMembersCreated, tone: 'text-olive' },
      { label: 'Povezani roditelji', val: c.guardiansLinked, tone: 'text-forest' },
      { label: 'Aktivnosti / učešća', val: `${c.activitiesImported} / ${c.participationsImported}`, tone: 'text-ink' },
      {
        label: 'Vještarstva / LZV / PO',
        val: `${c.memberSkillsImported} / ${c.memberProgressionsImported} / ${c.memberAwardsImported}`,
        tone: 'text-ink',
      },
      { label: 'Za ručnu provjeru', val: c.flaggedForReview, tone: 'text-rust' },
    ];
  });

  protected pickFile(event: Event): void {
    this.file.set((event.target as HTMLInputElement).files?.[0] ?? null);
    this.summary.set(null);
  }

  protected async run(mode: 'preview' | 'commit'): Promise<void> {
    const file = this.file();
    if (!file) return;
    this.loading.set(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await apiRequest<ImportSummary>(`/import/excel/${mode}`, { method: 'POST', formData: fd });
      this.summary.set(res);
      this.toast.show(
        mode === 'preview'
          ? 'Analiza Excel fajla završena. Pregledajte izvještaj prije potvrde.'
          : `Import uspješno završen! Uvezeno ${res.counts.membersImported} članova.`,
        'success',
        mode === 'preview' ? 'PREGLED' : 'UVEZENO'
      );
    } catch (err) {
      this.toast.show(errorMessage(err, 'Greška pri importu fajla.'), 'error');
    } finally {
      this.loading.set(false);
    }
  }
}
