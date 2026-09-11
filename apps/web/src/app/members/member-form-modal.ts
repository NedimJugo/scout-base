import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormArray, FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import {
  createMemberSchema,
  getCategoryForDob,
  getDefaultUnitNameForDob,
  GUARDIAN_RELATION_LABELS,
  isMinor,
} from '@scout-base/shared';
import { ApiError, apiRequest, todayIso } from '../core/api';
import { injectCatalogs, labelOptions, type SelectOption } from '../core/catalogs';
import { ToastService } from '../core/toast.service';
import { ButtonComponent } from '../shared/ui/button';
import { InputComponent, SelectComponent } from '../shared/ui/form-controls';
import { IconComponent, Icons } from '../shared/ui/icon';
import { ModalComponent } from '../shared/ui/modal';

type Gender = 'MALE' | 'FEMALE' | 'OTHER';
type Relation = 'MOTHER' | 'FATHER' | 'GUARDIAN';

export interface EditableMemberData {
  id: string;
  firstName: string;
  lastName: string;
  nickname?: string | null;
  gender: Gender;
  dateOfBirth: string | null;
  joinDate: string | null;
  phone: string | null;
  email: string | null;
  address?: string | null;
  active: boolean;
  exitDate?: string | null;
  exitReason?: string | null;
  notes?: string | null;
  unitId: string | null;
  dataProcessingConsent: boolean;
  dataProcessingConsentDate?: string | null;
  photoConsent: boolean;
  photoConsentDate?: string | null;
  guardians: Array<{
    firstName: string;
    lastName: string;
    phone: string;
    email?: string | null;
    relation: Relation;
  }>;
}

type GuardianForm = FormGroup<{
  firstName: FormControl<string>;
  lastName: FormControl<string>;
  phone: FormControl<string>;
  email: FormControl<string>;
  relation: FormControl<Relation>;
}>;

function text(value = ''): FormControl<string> {
  return new FormControl(value, { nonNullable: true });
}

function guardianGroup(g?: Partial<EditableMemberData['guardians'][number]>): GuardianForm {
  return new FormGroup({
    firstName: text(g?.firstName ?? ''),
    lastName: text(g?.lastName ?? ''),
    phone: text(g?.phone ?? ''),
    email: text(g?.email ?? ''),
    relation: new FormControl<Relation>(g?.relation ?? 'GUARDIAN', { nonNullable: true }),
  });
}

const GENDER_OPTIONS: SelectOption[] = [
  { value: 'FEMALE', label: 'Ženski' },
  { value: 'MALE', label: 'Muški' },
  { value: 'OTHER', label: 'Ostalo' },
];

@Component({
  selector: 'app-member-form-modal',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, ButtonComponent, InputComponent, SelectComponent, IconComponent, ModalComponent],
  template: `
    <app-modal
      [open]="open()"
      (closed)="closed.emit()"
      [heading]="member() ? 'Uredi člana: ' + member()!.firstName + ' ' + member()!.lastName : 'Novi član odreda'"
      subtitle="Sva polja se validiraju po pravilima odreda (BiH telefoni, dobne kategorije, staratelji)."
      size="lg"
    >
      <form [formGroup]="form" (ngSubmit)="submit(false)" class="space-y-5">
        @if (serverError()) {
          <div role="alert" class="rounded-journal border border-danger/40 bg-[var(--color-danger-bg)] p-3 text-sm text-danger">
            {{ serverError() }}
          </div>
        }

        @if (duplicateWarning()) {
          <div class="rounded-journal border border-warning bg-[var(--color-warning-bg)] p-3.5 text-sm text-ink">
            <div class="flex items-start gap-2.5">
              <app-icon [img]="icons.AlertTriangle" class="mt-0.5 h-4 w-4 shrink-0 text-warning" />
              <div class="space-y-2">
                <p class="font-semibold text-warning">Upozorenje na mogući duplikat</p>
                <p>{{ duplicateWarning() }}</p>
                <div class="flex gap-2">
                  <button appButton variant="accent" size="sm" (click)="submit(true)">Ipak sačuvaj kao novog člana</button>
                  <button appButton variant="secondary" size="sm" (click)="duplicateWarning.set(null)">Otkaži</button>
                </div>
              </div>
            </div>
          </div>
        }

        <div class="grid gap-3.5 sm:grid-cols-3">
          <app-input label="Ime" name="firstName" required formControlName="firstName" [error]="err('firstName')" />
          <app-input label="Prezime" name="lastName" required formControlName="lastName" [error]="err('lastName')" />
          <app-input label="Nadimak (opcionalno)" name="nickname" formControlName="nickname" [error]="err('nickname')" />
        </div>

        <div class="grid gap-3.5 sm:grid-cols-3">
          <app-select label="Spol" name="gender" required formControlName="gender" [options]="genderOptions" [error]="err('gender')" />
          <app-input label="Datum rođenja" name="dateOfBirth" type="date" required formControlName="dateOfBirth" [error]="err('dateOfBirth')" />
          <app-input label="Datum učlanjenja" name="joinDate" type="date" formControlName="joinDate" [error]="err('joinDate')" />
        </div>

        @if (category(); as cat) {
          @if (cat.code !== 'NEPOZNATO') {
            <div class="flex flex-wrap items-center justify-between gap-2 rounded-journal border border-border bg-paper px-3.5 py-2.5 text-xs">
              <span>Kategorija po godinama: <strong class="text-forest">{{ cat.label }}</strong></span>
              <span>Preporučeni vod: <strong class="text-rust">{{ recommendedUnit() ?? 'Bez voda (Brđani)' }}</strong></span>
            </div>
          }
        }

        <div class="grid gap-3.5 sm:grid-cols-3">
          <app-select
            label="Vod (moguća ručna izmjena)"
            name="unitId"
            formControlName="unitId"
            [placeholder]="recommendedUnit() ? 'Automatski (' + recommendedUnit() + ')' : 'Bez voda (Brđani)'"
            [options]="unitOptions()"
          />
          <app-input label="Telefon člana (BiH)" name="phone" placeholder="061 234 567" formControlName="phone" [error]="err('phone')" />
          <app-input label="Email (opcionalno)" name="email" type="email" placeholder="ime@primjer.ba" formControlName="email" [error]="err('email')" />
        </div>

        <app-input label="Adresa" name="address" formControlName="address" [error]="err('address')" />

        <!-- Parents / guardians (M:N) -->
        <div class="rounded-journal border border-border bg-paper p-4 space-y-3" formArrayName="guardians">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 class="text-sm font-semibold text-ink">
                Roditelji / Staratelji
                @if (memberIsMinor()) {
                  <span class="text-xs text-rust">(obavezno za maloljetne)</span>
                }
              </h3>
              <p class="text-xs text-ink-muted">Isti broj telefona automatski povezuje braću i sestre s istim roditeljem.</p>
            </div>
            <button appButton variant="secondary" size="sm" (click)="addGuardian()">
              <app-icon [img]="icons.Plus" class="h-3.5 w-3.5" />
              Dodaj roditelja
            </button>
          </div>

          @if (err('guardians')) {
            <p role="alert" class="text-xs font-medium text-danger">{{ err('guardians') }}</p>
          }

          @for (group of guardians.controls; track group; let idx = $index) {
            <div [formGroupName]="idx" class="grid items-start gap-2.5 rounded-journal border border-border bg-surface p-3 sm:grid-cols-12">
              <div class="sm:col-span-3">
                <app-input
                  label="Ime"
                  required
                  [name]="'guardians.' + idx + '.firstName'"
                  formControlName="firstName"
                  [error]="err('guardians.' + idx + '.firstName')"
                />
              </div>
              <div class="sm:col-span-3">
                <app-input
                  label="Prezime"
                  required
                  [name]="'guardians.' + idx + '.lastName'"
                  formControlName="lastName"
                  [error]="err('guardians.' + idx + '.lastName')"
                />
              </div>
              <div class="sm:col-span-3">
                <app-input
                  label="Telefon"
                  required
                  placeholder="061 234 567"
                  [name]="'guardians.' + idx + '.phone'"
                  formControlName="phone"
                  [error]="err('guardians.' + idx + '.phone')"
                />
              </div>
              <div class="sm:col-span-2">
                <app-select
                  label="Odnos"
                  [name]="'guardians.' + idx + '.relation'"
                  formControlName="relation"
                  [options]="relationOptions"
                />
              </div>
              <div class="flex justify-end pt-6 sm:col-span-1">
                <button
                  type="button"
                  (click)="guardians.removeAt(idx)"
                  aria-label="Ukloni roditelja"
                  class="rounded p-1.5 text-ink-muted hover:bg-surface-hover hover:text-danger"
                >
                  <app-icon [img]="icons.Trash2" class="h-4 w-4" />
                </button>
              </div>
            </div>
          }
        </div>

        <!-- Status and consents -->
        <div class="grid gap-4 sm:grid-cols-2">
          <div class="rounded-journal border border-border bg-paper p-3.5 space-y-2.5">
            <label class="flex items-center gap-2 text-sm font-medium text-ink">
              <input type="checkbox" formControlName="active" class="accent-forest h-4 w-4" />
              Aktivan član odreda
            </label>
            @if (!values().active) {
              <div class="grid gap-2.5 pt-1">
                <app-input label="Datum izlaska" name="exitDate" type="date" formControlName="exitDate" [error]="err('exitDate')" />
                <app-input label="Razlog izlaska" name="exitReason" formControlName="exitReason" [error]="err('exitReason')" />
              </div>
            }
          </div>

          <div class="rounded-journal border border-border bg-paper p-3.5 space-y-2.5">
            <p class="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-forest">
              <app-icon [img]="icons.ShieldCheck" class="h-4 w-4" /> Saglasnosti roditelja (zaštita djece)
            </p>
            <div class="grid grid-cols-2 gap-2 items-center">
              <label class="flex items-center gap-2 text-xs text-ink">
                <input type="checkbox" formControlName="dataProcessingConsent" class="accent-forest" />
                Obrada podataka
              </label>
              <app-input type="date" name="dataProcessingConsentDate" formControlName="dataProcessingConsentDate" />
            </div>
            <div class="grid grid-cols-2 gap-2 items-center">
              <label class="flex items-center gap-2 text-xs text-ink">
                <input type="checkbox" formControlName="photoConsent" class="accent-forest" />
                Fotografisanje
              </label>
              <app-input type="date" name="photoConsentDate" formControlName="photoConsentDate" />
            </div>
          </div>
        </div>

        <div>
          <label for="member-notes" class="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink-muted">Napomena</label>
          <textarea
            id="member-notes"
            rows="2"
            formControlName="notes"
            class="w-full rounded-journal border border-border bg-surface px-3 py-2 text-sm text-ink focus:border-forest"
          ></textarea>
        </div>

        <div class="flex justify-end gap-2 border-t border-border pt-4">
          <button appButton variant="secondary" (click)="closed.emit()">Odustani</button>
          <button appButton type="submit" variant="accent" [loading]="submitting()">
            {{ member() ? 'Sačuvaj izmjene' : 'Upiši člana' }}
          </button>
        </div>
      </form>
    </app-modal>
  `,
})
export class MemberFormModalComponent {
  readonly open = input.required<boolean>();
  readonly member = input<EditableMemberData | null>(null);
  readonly closed = output<void>();
  readonly saved = output<void>();

  private readonly toast = inject(ToastService);
  protected readonly catalogs = injectCatalogs();
  protected readonly icons = Icons;
  protected readonly genderOptions = GENDER_OPTIONS;
  protected readonly relationOptions = labelOptions(GUARDIAN_RELATION_LABELS);

  protected readonly form = new FormGroup({
    firstName: text(),
    lastName: text(),
    nickname: text(),
    gender: new FormControl<Gender>('FEMALE', { nonNullable: true }),
    dateOfBirth: text(),
    joinDate: text(todayIso()),
    phone: text(),
    email: text(),
    address: text(),
    active: new FormControl(true, { nonNullable: true }),
    exitDate: text(),
    exitReason: text(),
    notes: text(),
    unitId: new FormControl<string | null>(null),
    dataProcessingConsent: new FormControl(false, { nonNullable: true }),
    dataProcessingConsentDate: text(),
    photoConsent: new FormControl(false, { nonNullable: true }),
    photoConsentDate: text(),
    guardians: new FormArray<GuardianForm>([]),
  });

  protected get guardians(): FormArray<GuardianForm> {
    return this.form.controls.guardians;
  }

  protected readonly values = toSignal(this.form.valueChanges, { initialValue: this.form.getRawValue() });
  protected readonly errors = signal<Record<string, string>>({});
  protected readonly duplicateWarning = signal<string | null>(null);
  protected readonly serverError = signal<string | null>(null);
  protected readonly submitting = signal(false);
  private submittedOnce = false;

  private readonly dob = computed(() => this.values().dateOfBirth || '');
  protected readonly category = computed(() => (this.dob() ? getCategoryForDob(this.dob()) : null));
  protected readonly recommendedUnit = computed(() =>
    this.dob() ? getDefaultUnitNameForDob(this.dob()) : null
  );
  protected readonly memberIsMinor = computed(() => (this.dob() ? isMinor(this.dob()) : false));
  protected readonly unitOptions = computed<SelectOption[]>(() =>
    (this.catalogs.data()?.units ?? []).map((u) => ({
      value: u.id,
      label: `${u.name} (${u.minAge}–${u.maxAge} god.)`,
    }))
  );

  constructor() {
    // Every time the dialog opens, the form is filled with the member (or empty values).
    effect(() => {
      if (!this.open()) return;
      const member = this.member();
      untracked(() => this.resetForm(member));
    });

    // Like zodResolver: after the first submit, errors refresh on every change.
    this.form.valueChanges.pipe(takeUntilDestroyed(inject(DestroyRef))).subscribe(() => {
      if (this.submittedOnce) this.validate();
    });
  }

  protected err(path: string): string | undefined {
    return this.errors()[path];
  }

  protected addGuardian(): void {
    this.guardians.push(guardianGroup({ lastName: this.form.controls.lastName.value || '' }));
  }

  private resetForm(member: EditableMemberData | null): void {
    this.submittedOnce = false;
    this.errors.set({});
    this.duplicateWarning.set(null);
    this.serverError.set(null);
    this.guardians.clear({ emitEvent: false });
    for (const g of member?.guardians ?? []) {
      this.guardians.push(guardianGroup(g), { emitEvent: false });
    }
    this.form.reset({
      firstName: member?.firstName ?? '',
      lastName: member?.lastName ?? '',
      nickname: member?.nickname ?? '',
      gender: member?.gender ?? 'FEMALE',
      dateOfBirth: member?.dateOfBirth ?? '',
      joinDate: member ? (member.joinDate ?? '') : todayIso(),
      phone: member?.phone ?? '',
      email: member?.email ?? '',
      address: member?.address ?? '',
      active: member?.active ?? true,
      exitDate: member?.exitDate ?? '',
      exitReason: member?.exitReason ?? '',
      notes: member?.notes ?? '',
      unitId: member?.unitId ?? null,
      dataProcessingConsent: member?.dataProcessingConsent ?? false,
      dataProcessingConsentDate: member?.dataProcessingConsentDate ?? '',
      photoConsent: member?.photoConsent ?? false,
      photoConsentDate: member?.photoConsentDate ?? '',
      guardians: (member?.guardians ?? []).map((g) => ({
        firstName: g.firstName,
        lastName: g.lastName,
        phone: g.phone,
        email: g.email ?? '',
        relation: g.relation,
      })),
    });
  }

  private rawValues() {
    const raw = this.form.getRawValue();
    return { ...raw, unitId: raw.unitId || null };
  }

  /** Validates with the same Zod schema as the backend; returns the data, or null if there are errors. */
  private validate() {
    const parsed = createMemberSchema.safeParse(this.rawValues());
    if (parsed.success) {
      this.errors.set({});
      return parsed.data;
    }
    const errs: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const key = issue.path.join('.') || '_form';
      if (!errs[key]) errs[key] = issue.message;
    }
    this.errors.set(errs);
    return null;
  }

  protected async submit(confirmDuplicate: boolean): Promise<void> {
    this.submittedOnce = true;
    const values = this.validate();
    if (!values) return;

    this.serverError.set(null);
    this.submitting.set(true);
    const member = this.member();
    try {
      if (member) {
        await apiRequest(`/members/${member.id}`, { method: 'PUT', body: values });
        this.toast.show(`Podaci za člana ${values.firstName} ${values.lastName} su ažurirani.`, 'success');
      } else {
        await apiRequest('/members', { method: 'POST', body: { ...values, confirmDuplicate } });
        this.toast.show(`Član ${values.firstName} ${values.lastName} je uspješno upisan.`, 'success', 'UPISANO');
      }
      this.saved.emit();
      this.closed.emit();
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.code === 'DUPLICATE_WARNING') {
          this.duplicateWarning.set(err.message);
          return;
        }
        if (err.fieldErrors) {
          const errs = { ...this.errors() };
          for (const [field, messages] of Object.entries(err.fieldErrors)) {
            if (messages[0]) errs[field] = messages[0];
          }
          this.errors.set(errs);
        }
        this.serverError.set(err.message);
      } else {
        this.serverError.set('Greška pri spremanju člana.');
      }
    } finally {
      this.submitting.set(false);
    }
  }
}
