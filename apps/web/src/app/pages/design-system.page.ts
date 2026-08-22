import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ToastService } from '../core/toast.service';
import { ButtonComponent } from '../shared/ui/button';
import { CardComponent, CardHeaderComponent } from '../shared/ui/card';
import { EmptyStateComponent } from '../shared/ui/empty-state';
import { InputComponent, SelectComponent } from '../shared/ui/form-controls';
import { PatchBadgeComponent } from '../shared/ui/patch-badge';
import { TopographicBgComponent } from '../shared/ui/topographic-bg';
import { UnitChipComponent } from '../shared/ui/unit-chip';

const SWATCHES = [
  { name: 'Šumska zelena (Primary)', hex: '#1F3D2B', token: '--color-forest' },
  { name: 'Maslinasta / Kaki', hex: '#6B7F4E', token: '--color-olive' },
  { name: 'Papir / Pergament', hex: '#F4EFE4', token: '--color-paper' },
  { name: 'Zemljano narančasta (CTA)', hex: '#C2562B', token: '--color-rust' },
  { name: 'Tamni ugalj (Ink)', hex: '#1E1E1A', token: '--color-ink' },
];

@Component({
  selector: 'app-design-system-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ButtonComponent,
    CardComponent,
    CardHeaderComponent,
    EmptyStateComponent,
    InputComponent,
    SelectComponent,
    PatchBadgeComponent,
    TopographicBgComponent,
    UnitChipComponent,
  ],
  template: `
    <div class="space-y-6">
      <div class="relative overflow-hidden rounded-journal border border-border bg-forest px-6 py-6 text-[#F4EFE4]">
        <app-topo-bg class="absolute inset-0 h-full w-full text-[#F4EFE4]" />
        <div class="relative z-10">
          <p class="font-mono text-[11px] uppercase tracking-[0.2em] text-[#E59776]">
            Mini Design System · Terenski dnevnik / Topografska karta
          </p>
          <h1 class="mt-1 font-display text-3xl font-bold">Tokeni, tipografija i izviđačke komponente</h1>
          <p class="mt-1 text-sm text-[#F4EFE4]/80">
            WCAG AA kontrast, podrška za č, ć, ž, š, đ, tabularni brojevi i tamni način „Noć na logorovanju“.
          </p>
        </div>
      </div>

      <app-card>
        <app-card-header heading="Paleta boja" subtitle="Prirodni tonovi terenskog dnevnika i topografske karte" />
        <div class="grid grid-cols-2 gap-3 sm:grid-cols-5">
          @for (s of swatches; track s.token) {
            <div class="rounded-journal border border-border bg-paper p-2.5">
              <div class="h-14 w-full rounded-sm border border-black/10" [style.background-color]="s.hex"></div>
              <p class="mt-2 text-xs font-semibold text-ink">{{ s.name }}</p>
              <p class="font-mono text-[11px] text-ink-muted">{{ s.hex }}</p>
            </div>
          }
        </div>
      </app-card>

      <app-card>
        <app-card-header heading="Dugmad i pečat-obavijesti" />
        <div class="flex flex-wrap gap-2.5">
          <button appButton variant="primary" (click)="toast.show('Akcija uspješno evidentirana u dnevnik.', 'success')">
            Primarno (Šumska)
          </button>
          <button appButton variant="accent" (click)="toast.show('Novo vještarstvo našiveno!', 'success', 'NAŠIVENO')">
            Akcent CTA (Hrđa)
          </button>
          <button appButton variant="secondary" (click)="toast.show('Provjerite kontakt roditelja.', 'warning')">
            Sekundarno (Papir)
          </button>
          <button appButton variant="danger" (click)="toast.show('Datum učlanjenja nije ispravan.', 'error')">Opasnost</button>
          <button appButton variant="ghost">Ghost</button>
        </div>
      </app-card>

      <div class="grid gap-6 lg:grid-cols-2">
        <app-card>
          <app-card-header heading="Vodovi (dosljedne boje i amblemi)" />
          <div class="flex flex-wrap gap-3">
            <app-unit-chip name="Zvjezdice" color="#D4A017" icon="star" size="md" />
            <app-unit-chip name="Orlovi" color="#8C5327" icon="bird" size="md" />
            <app-unit-chip name="Lastavice" color="#2F6F73" icon="feather" size="md" />
            <app-unit-chip name="Vidre" color="#1F3D2B" icon="waves" size="md" />
            <app-unit-chip [name]="null" size="md" />
          </div>
        </app-card>

        <app-card>
          <app-card-header heading="Našivke (Vještarstva & LZV)" subtitle="Stečene u boji sa šavom vs. nepostignuti obris" />
          <div class="flex flex-wrap gap-6">
            <app-patch-badge name="Čvorolog" shape="hexagon" color="#1F3D2B" [earned]="true" date="2024-03-24" [animate]="true" />
            <app-patch-badge name="Plivač" shape="hexagon" color="#2F6F73" [earned]="true" date="2024-08-06" [animate]="true" />
            <app-patch-badge name="Astronaut" shape="hexagon" color="#6B7F4E" [earned]="false" />
            <app-patch-badge name="Prva zvijezda" shape="circle" color="#C2562B" [earned]="true" date="2023-11-25" [animate]="true" />
            <app-patch-badge name="Izviđač vitez" shape="circle" color="#B5832A" [earned]="false" />
          </div>
        </app-card>
      </div>

      <app-card>
        <app-card-header heading="Polja forme i prikaz grešaka na bosanskom" />
        <div class="grid gap-4 sm:grid-cols-3">
          <app-input label="Ime i prezime" defaultValue="Ajla Šehić" hint="Podrška za č, ć, ž, š, đ" />
          <app-input
            label="Datum učlanjenja"
            type="date"
            defaultValue="2022-03-03"
            error="Datum učlanjenja ne može biti prije datuma rođenja"
          />
          <app-select label="Vod" [options]="unitDemoOptions" />
        </div>
      </app-card>

      <app-empty-state
        illustration="tent"
        heading="Prazno stanje u stilu terenskog dnevnika"
        description="Ilustracije šatora, ruksaka i kompasa s topografskim izohipsama u pozadini i jasnom akcijom."
      >
        <button emptyAction appButton variant="accent">Započni unos</button>
      </app-empty-state>
    </div>
  `,
})
export class DesignSystemPage {
  protected readonly toast = inject(ToastService);
  protected readonly swatches = SWATCHES;
  protected readonly unitDemoOptions = [
    { value: 'vidre', label: 'Vidre (15–18 god.)' },
    { value: 'lastavice', label: 'Lastavice (12–14 god.)' },
  ];
}
