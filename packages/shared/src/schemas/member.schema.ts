import { z } from 'zod';
import { calculateAge } from '../domain/age-rules.js';
import {
  bihPhoneOptionalSchema,
  bihPhoneRequiredSchema,
  genderEnum,
  guardianRelationEnum,
  isNotFutureDate,
  isoDateSchema,
  nameFieldSchema,
  optionalEmailSchema,
  optionalIsoDateSchema,
} from './common.schema.js';

export const guardianInputSchema = z.object({
  id: z.string().uuid().optional(),
  firstName: nameFieldSchema('Ime roditelja/staratelja'),
  lastName: nameFieldSchema('Prezime roditelja/staratelja'),
  phone: bihPhoneRequiredSchema,
  email: optionalEmailSchema,
  relation: guardianRelationEnum.default('GUARDIAN'),
});

export type GuardianInput = z.infer<typeof guardianInputSchema>;

export const memberBaseSchema = z.object({
  firstName: nameFieldSchema('Ime'),
  lastName: nameFieldSchema('Prezime'),
  nickname: z
    .string()
    .trim()
    .max(50, 'Nadimak može imati najviše 50 znakova')
    .nullable()
    .optional(),
  gender: genderEnum,
  dateOfBirth: isoDateSchema('Datum rođenja'),
  joinDate: optionalIsoDateSchema('Datum učlanjenja'),
  phone: bihPhoneOptionalSchema,
  email: optionalEmailSchema,
  address: z
    .string()
    .trim()
    .max(200, 'Adresa može imati najviše 200 znakova')
    .nullable()
    .optional(),
  active: z.boolean().default(true),
  exitDate: optionalIsoDateSchema('Datum izlaska'),
  exitReason: z
    .string()
    .trim()
    .max(300, 'Razlog izlaska može imati najviše 300 znakova')
    .nullable()
    .optional(),
  notes: z.string().trim().max(2000, 'Napomena može imati najviše 2000 znakova').nullable().optional(),
  photoUrl: z.string().url('Neispravan URL fotografije').nullable().optional().or(z.literal('')),
  unitId: z.string().uuid('Neispravan ID voda').nullable().optional(),
  dataProcessingConsent: z.boolean().default(false),
  dataProcessingConsentDate: optionalIsoDateSchema('Datum saglasnosti za obradu podataka'),
  photoConsent: z.boolean().default(false),
  photoConsentDate: optionalIsoDateSchema('Datum saglasnosti za fotografisanje'),
  guardians: z.array(guardianInputSchema).default([]),
  confirmDuplicate: z.boolean().optional(),
});

export const createMemberSchema = memberBaseSchema.superRefine((data, ctx) => {
  // 1. Date of birth: not in future, age between 4 and 100
  if (!isNotFutureDate(data.dateOfBirth)) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['dateOfBirth'],
      message: 'Datum rođenja ne može biti u budućnosti',
    });
  } else {
    const age = calculateAge(data.dateOfBirth);
    if (!age || age.years < 4 || age.years > 100) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['dateOfBirth'],
        message: 'Starost člana mora biti između 4 i 100 godina',
      });
    }

    // Minor (<18) must have at least one guardian with contact
    if (age && age.years < 18 && data.guardians.length === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['guardians'],
        message: 'Maloljetni član (mlađi od 18 godina) mora imati barem jednog roditelja ili staratelja s kontakt brojem',
      });
    }
  }

  // 2. Join date: not before DOB and not in future
  if (data.joinDate) {
    if (!isNotFutureDate(data.joinDate)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['joinDate'],
        message: 'Datum učlanjenja ne može biti u budućnosti',
      });
    }
    if (data.joinDate < data.dateOfBirth) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['joinDate'],
        message: 'Datum učlanjenja ne može biti prije datuma rođenja',
      });
    }
  }

  // 3. Exit date: not before join date (or DOB), not in future
  if (data.exitDate) {
    if (!isNotFutureDate(data.exitDate)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['exitDate'],
        message: 'Datum izlaska ne može biti u budućnosti',
      });
    }
    if (data.joinDate && data.exitDate < data.joinDate) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['exitDate'],
        message: 'Datum izlaska ne može biti prije datuma učlanjenja',
      });
    }
    if (data.exitDate < data.dateOfBirth) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['exitDate'],
        message: 'Datum izlaska ne može biti prije datuma rođenja',
      });
    }
  }
});

export type CreateMemberInput = z.infer<typeof createMemberSchema>;

export const updateMemberSchema = memberBaseSchema.partial().superRefine((data, ctx) => {
  if (data.dateOfBirth) {
    if (!isNotFutureDate(data.dateOfBirth)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['dateOfBirth'],
        message: 'Datum rođenja ne može biti u budućnosti',
      });
    } else {
      const age = calculateAge(data.dateOfBirth);
      if (!age || age.years < 4 || age.years > 100) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['dateOfBirth'],
          message: 'Starost člana mora biti između 4 i 100 godina',
        });
      }
      if (age && age.years < 18 && data.guardians !== undefined && data.guardians.length === 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['guardians'],
          message: 'Maloljetni član (mlađi od 18 godina) mora imati barem jednog roditelja ili staratelja s kontakt brojem',
        });
      }
    }
  }

  if (data.joinDate) {
    if (!isNotFutureDate(data.joinDate)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['joinDate'],
        message: 'Datum učlanjenja ne može biti u budućnosti',
      });
    }
    if (data.dateOfBirth && data.joinDate < data.dateOfBirth) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['joinDate'],
        message: 'Datum učlanjenja ne može biti prije datuma rođenja',
      });
    }
  }

  if (data.exitDate) {
    if (!isNotFutureDate(data.exitDate)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['exitDate'],
        message: 'Datum izlaska ne može biti u budućnosti',
      });
    }
    if (data.joinDate && data.exitDate < data.joinDate) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['exitDate'],
        message: 'Datum izlaska ne može biti prije datuma učlanjenja',
      });
    }
  }
});

export type UpdateMemberInput = z.infer<typeof updateMemberSchema>;

export const bulkMemberActionSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('CHANGE_UNIT'),
    memberIds: z.array(z.string().uuid()).min(1, 'Odaberite barem jednog člana'),
    unitId: z.string().uuid('Odaberite vod').nullable(),
  }),
  z.object({
    action: z.literal('ADD_TO_ACTIVITY'),
    memberIds: z.array(z.string().uuid()).min(1, 'Odaberite barem jednog člana'),
    activityId: z.string().uuid('Odaberite aktivnost'),
    role: z.enum(['PARTICIPANT', 'LEADER', 'HELPER']).default('PARTICIPANT'),
  }),
  z.object({
    action: z.literal('ASSIGN_SKILL'),
    memberIds: z.array(z.string().uuid()).min(1, 'Odaberite barem jednog člana'),
    skillId: z.string().uuid('Odaberite vještarstvo'),
    achievedDate: isoDateSchema('Datum sticanja'),
    confirmedBy: z.string().trim().max(100).optional(),
  }),
  z.object({
    action: z.literal('MARK_FEE_PAID'),
    memberIds: z.array(z.string().uuid()).min(1, 'Odaberite barem jednog člana'),
    year: z.number().int().min(2000).max(2100),
    amount: z.number().positive('Iznos mora biti veći od 0'),
    paymentDate: isoDateSchema('Datum uplate'),
    paymentMethod: z.enum(['CASH', 'BANK_TRANSFER', 'OTHER']).default('CASH'),
  }),
]);

export type BulkMemberActionInput = z.infer<typeof bulkMemberActionSchema>;
