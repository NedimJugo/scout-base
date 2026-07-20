import { z } from 'zod';
import { normalizeBihPhone, normalizeName } from '../domain/normalizers.js';

export const BOSNIAN_NAME_REGEX = /^[A-Za-zČčĆćŽžŠšĐđ\s-]+$/;

export const nameFieldSchema = (fieldLabel: string) =>
  z
    .string({ required_error: `${fieldLabel} je obavezno polje` })
    .transform((val) => normalizeName(val))
    .refine((val) => val.length >= 2, {
      message: `${fieldLabel} mora imati najmanje 2 znaka`,
    })
    .refine((val) => val.length <= 50, {
      message: `${fieldLabel} može imati najviše 50 znakova`,
    })
    .refine((val) => BOSNIAN_NAME_REGEX.test(val), {
      message: `${fieldLabel} smije sadržavati samo slova (uključujući č, ć, ž, š, đ), razmak i crticu`,
    });

export const isoDateSchema = (fieldLabel: string) =>
  z
    .string({ required_error: `${fieldLabel} je obavezno polje` })
    .regex(/^\d{4}-\d{2}-\d{2}$/, `${fieldLabel} mora biti validan datum (GGGG-MM-DD)`)
    .refine((val) => {
      const d = new Date(`${val}T00:00:00Z`);
      return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === val;
    }, `${fieldLabel} nije ispravan kalendarski datum`);

export const optionalIsoDateSchema = (fieldLabel: string) =>
  z
    .union([z.literal(''), z.null(), z.undefined(), isoDateSchema(fieldLabel)])
    .transform((val) => (val === '' || val === undefined ? null : val));

export const bihPhoneOptionalSchema = z
  .union([z.literal(''), z.null(), z.undefined(), z.string()])
  .transform((val) => {
    if (!val || val.trim() === '') return null;
    return val.trim();
  })
  .refine(
    (val) => {
      if (val === null) return true;
      return normalizeBihPhone(val) !== null;
    },
    {
      message: 'Unesite ispravan BiH broj telefona (npr. 061 234 567 ili 036 123 456)',
    }
  )
  .transform((val) => (val ? normalizeBihPhone(val) : null));

export const bihPhoneRequiredSchema = z
  .string({ required_error: 'Kontakt telefon je obavezan' })
  .min(1, 'Kontakt telefon je obavezan')
  .refine((val) => normalizeBihPhone(val) !== null, {
    message: 'Unesite ispravan BiH broj telefona (npr. 061 234 567 ili 036 123 456)',
  })
  .transform((val) => normalizeBihPhone(val)!);

export const optionalEmailSchema = z
  .union([z.literal(''), z.null(), z.undefined(), z.string()])
  .transform((val) => (val && val.trim() !== '' ? val.trim().toLowerCase() : null))
  .refine(
    (val) => {
      if (val === null) return true;
      return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val);
    },
    { message: 'Unesite ispravnu email adresu' }
  );

export function isNotFutureDate(isoDate: string, refDate: Date = new Date()): boolean {
  const today = refDate.toISOString().slice(0, 10);
  return isoDate <= today;
}

export const genderEnum = z.enum(['MALE', 'FEMALE', 'OTHER'], {
  errorMap: () => ({ message: 'Odaberite spol (Muški, Ženski ili Ostalo)' }),
});

export const userRoleEnum = z.enum(['ADMIN', 'TROOP_LEADER', 'UNIT_LEADER', 'READ_ONLY']);
export type UserRole = z.infer<typeof userRoleEnum>;

export const guardianRelationEnum = z.enum(['MOTHER', 'FATHER', 'GUARDIAN']);
export type GuardianRelation = z.infer<typeof guardianRelationEnum>;

export const feeStatusEnum = z.enum(['PAID', 'PARTIAL', 'UNPAID']);
export type FeeStatus = z.infer<typeof feeStatusEnum>;

export const paymentMethodEnum = z.enum(['CASH', 'BANK_TRANSFER', 'OTHER']);
export type PaymentMethod = z.infer<typeof paymentMethodEnum>;

export const participantRoleEnum = z.enum(['PARTICIPANT', 'LEADER', 'HELPER']);
export type ParticipantRole = z.infer<typeof participantRoleEnum>;

export const USER_ROLE_LABELS: Record<UserRole, string> = {
  ADMIN: 'Administrator',
  TROOP_LEADER: 'Starješina / Načelnik',
  UNIT_LEADER: 'Vođa voda',
  READ_ONLY: 'Pregled (čitanje)',
};

export const GENDER_LABELS: Record<z.infer<typeof genderEnum>, string> = {
  MALE: 'Muški',
  FEMALE: 'Ženski',
  OTHER: 'Ostalo',
};

export const GUARDIAN_RELATION_LABELS: Record<GuardianRelation, string> = {
  MOTHER: 'Majka',
  FATHER: 'Otac',
  GUARDIAN: 'Staratelj',
};

export const FEE_STATUS_LABELS: Record<FeeStatus, string> = {
  PAID: 'Plaćeno',
  PARTIAL: 'Djelimično',
  UNPAID: 'Neplaćeno',
};

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  CASH: 'Gotovina',
  BANK_TRANSFER: 'Žiralno / Banka',
  OTHER: 'Ostalo',
};

export const PARTICIPANT_ROLE_LABELS: Record<ParticipantRole, string> = {
  PARTICIPANT: 'Učesnik',
  LEADER: 'Vođa',
  HELPER: 'Pomoć',
};
