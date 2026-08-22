import {
  ChangeDetectionStrategy,
  Component,
  booleanAttribute,
  computed,
  forwardRef,
  input,
  signal,
} from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';
import type { SelectOption } from '../../core/catalogs';

let nextId = 0;

const LABEL_CLASS = 'text-xs font-semibold uppercase tracking-wide text-ink-muted';

/**
 * Text field with a label, error and hint.
 * Works with both [(ngModel)] and formControlName.
 * type="date" uses the native date picker.
 */
@Component({
  selector: 'app-input',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [
    { provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => InputComponent), multi: true },
  ],
  host: { class: 'flex flex-col gap-1' },
  template: `
    @if (label()) {
      <label [attr.for]="inputId()" class="${LABEL_CLASS}">
        {{ label() }}
        @if (required()) {
          <span class="ml-0.5 text-rust">*</span>
        }
      </label>
    }
    <input
      [id]="inputId()"
      [attr.name]="name() || null"
      [type]="type()"
      [value]="value()"
      [disabled]="isDisabled()"
      [required]="required()"
      [attr.placeholder]="placeholder() || null"
      [attr.autocomplete]="autocomplete() || null"
      [attr.aria-invalid]="error() ? 'true' : 'false'"
      [class]="inputClasses()"
      (input)="onInput($event)"
      (blur)="onTouched()"
    />
    @if (error()) {
      <p role="alert" class="text-xs font-medium text-danger">{{ error() }}</p>
    } @else if (hint()) {
      <p class="text-xs text-ink-muted">{{ hint() }}</p>
    }
  `,
})
export class InputComponent implements ControlValueAccessor {
  readonly label = input<string>();
  readonly error = input<string | null | undefined>();
  readonly hint = input<string>();
  readonly id = input<string>();
  readonly name = input<string>();
  readonly type = input<string>('text');
  readonly placeholder = input<string>();
  readonly autocomplete = input<string>();
  readonly required = input(false, { transform: booleanAttribute });
  /** Initial value when the field is not bound to a form (e.g. on the design system page). */
  readonly defaultValue = input<string>();

  protected readonly value = signal('');
  protected readonly isDisabled = signal(false);
  private readonly fallbackId = `app-input-${++nextId}`;
  private touched = false;

  protected readonly inputId = computed(() => this.id() ?? this.name() ?? this.fallbackId);
  protected readonly inputClasses = computed(
    () =>
      'w-full rounded-journal border bg-surface px-3 py-2 text-sm text-ink placeholder:text-ink-muted/60 ' +
      'transition-colors focus:border-forest ' +
      (this.error() ? 'border-danger' : 'border-border') +
      (this.type() === 'date' ? ' tabular-nums' : '')
  );

  private onChange: (value: string) => void = () => {};
  protected onTouched: () => void = () => {
    this.touched = true;
  };

  ngOnInit(): void {
    const initial = this.defaultValue();
    if (initial !== undefined && !this.touched) this.value.set(initial);
  }

  protected onInput(event: Event): void {
    const next = (event.target as HTMLInputElement).value;
    this.value.set(next);
    this.onChange(next);
  }

  writeValue(value: unknown): void {
    this.value.set(value === null || value === undefined ? '' : String(value));
  }
  registerOnChange(fn: (value: string) => void): void {
    this.onChange = fn;
  }
  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }
  setDisabledState(disabled: boolean): void {
    this.isDisabled.set(disabled);
  }
}

@Component({
  selector: 'app-select',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [
    { provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => SelectComponent), multi: true },
  ],
  host: { class: 'flex flex-col gap-1' },
  template: `
    @if (label()) {
      <label [attr.for]="selectId()" class="${LABEL_CLASS}">
        {{ label() }}
        @if (required()) {
          <span class="ml-0.5 text-rust">*</span>
        }
      </label>
    }
    <select
      [id]="selectId()"
      [attr.name]="name() || null"
      [disabled]="isDisabled()"
      [required]="required()"
      [attr.aria-invalid]="error() ? 'true' : 'false'"
      [class]="selectClasses()"
      (change)="onSelect($event)"
      (blur)="onTouched()"
    >
      @if (placeholder() !== undefined) {
        <option value="" [selected]="value() === ''">{{ placeholder() }}</option>
      }
      @for (opt of options(); track opt.value) {
        <option [value]="opt.value" [selected]="opt.value === value()">{{ opt.label }}</option>
      }
    </select>
    @if (error()) {
      <p role="alert" class="text-xs font-medium text-danger">{{ error() }}</p>
    } @else if (hint()) {
      <p class="text-xs text-ink-muted">{{ hint() }}</p>
    }
  `,
})
export class SelectComponent implements ControlValueAccessor {
  readonly label = input<string>();
  readonly error = input<string | null | undefined>();
  readonly hint = input<string>();
  readonly id = input<string>();
  readonly name = input<string>();
  readonly options = input.required<SelectOption[]>();
  readonly placeholder = input<string>();
  readonly required = input(false, { transform: booleanAttribute });

  protected readonly value = signal('');
  protected readonly isDisabled = signal(false);
  private readonly fallbackId = `app-select-${++nextId}`;

  protected readonly selectId = computed(() => this.id() ?? this.name() ?? this.fallbackId);
  protected readonly selectClasses = computed(
    () =>
      'w-full rounded-journal border bg-surface px-3 py-2 text-sm text-ink transition-colors focus:border-forest ' +
      (this.error() ? 'border-danger' : 'border-border')
  );

  private onChange: (value: string) => void = () => {};
  protected onTouched: () => void = () => {};

  protected onSelect(event: Event): void {
    const next = (event.target as HTMLSelectElement).value;
    this.value.set(next);
    this.onChange(next);
  }

  writeValue(value: unknown): void {
    this.value.set(value === null || value === undefined ? '' : String(value));
  }
  registerOnChange(fn: (value: string) => void): void {
    this.onChange = fn;
  }
  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }
  setDisabledState(disabled: boolean): void {
    this.isDisabled.set(disabled);
  }
}
