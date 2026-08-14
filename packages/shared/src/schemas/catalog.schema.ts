import { z } from 'zod';
import {
  feeStatusEnum,
  isNotFutureDate,
  optionalIsoDateSchema,
  paymentMethodEnum,
} from './common.schema.js';

export const upsertMembershipFeeSchema = z
  .object({
    memberId: z.string().uuid('Odaberite člana'),
    year: z
      .number({ required_error: 'Godina je obavezna' })
      .int('Godina mora biti cijeli broj')
      .min(2000, 'Godina mora biti 2000 ili novija')
      .max(2100, 'Godina nije ispravna'),
    amount: z
      .number({ required_error: 'Iznos je obavezan' })
      .min(0, 'Iznos ne može biti negativan')
      .max(10000, 'Iznos je nerealan'),
    paidAmount: z
      .number()
      .min(0, 'Uplaćeni iznos ne može biti negativan')
      .max(10000)
      .default(0),
    status: feeStatusEnum,
    paymentDate: optionalIsoDateSchema('Datum uplate'),
    paymentMethod: paymentMethodEnum.nullable().optional(),
    notes: z.string().trim().max(500).nullable().optional(),
  })
  .superRefine((data, ctx) => {
    if (data.status === 'PAID' && !data.paymentDate) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['paymentDate'],
        message: 'Datum uplate je obavezan za plaćenu članarinu',
      });
    }
    if (data.paymentDate && !isNotFutureDate(data.paymentDate)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['paymentDate'],
        message: 'Datum uplate ne može biti u budućnosti',
      });
    }
    if (data.paidAmount > data.amount && data.amount > 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['paidAmount'],
        message: 'Uplaćeni iznos ne može biti veći od iznosa članarine',
      });
    }
  });

export type UpsertMembershipFeeInput = z.infer<typeof upsertMembershipFeeSchema>;

// Catalog schemas (editable from Settings)
export const unitCatalogSchema = z
  .object({
    name: z.string().trim().min(2, 'Naziv voda mora imati najmanje 2 znaka').max(60),
    minAge: z.number().int().min(0).max(100),
    maxAge: z.number().int().min(0).max(100),
    color: z.string().regex(/^#[0-9A-Fa-f]{6}$/, 'Boja mora biti validan HEX kod (npr. #2E6F40)'),
    icon: z.string().trim().min(1).max(30),
    leaderId: z.string().uuid().nullable().optional(),
  })
  .superRefine((data, ctx) => {
    if (data.maxAge < data.minAge) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['maxAge'],
        message: 'Maksimalna dob ne može biti manja od minimalne',
      });
    }
  });

export type UnitCatalogInput = z.infer<typeof unitCatalogSchema>;

export const roleCatalogSchema = z.object({
  name: z.string().trim().min(2, 'Naziv funkcije mora imati najmanje 2 znaka').max(80),
  description: z.string().trim().max(300).nullable().optional(),
  isUniqueActive: z.boolean().default(false),
});

export type RoleCatalogInput = z.infer<typeof roleCatalogSchema>;

export const skillCatalogSchema = z.object({
  name: z.string().trim().min(2, 'Naziv vještarstva mora imati najmanje 2 znaka').max(80),
  category: z.string().trim().max(60).nullable().optional(),
  description: z.string().trim().max(500).nullable().optional(),
  icon: z.string().trim().max(30).default('compass'),
  color: z.string().regex(/^#[0-9A-Fa-f]{6}$/).default('#4B6B4F'),
});

export type SkillCatalogInput = z.infer<typeof skillCatalogSchema>;

export const progressionLevelCatalogSchema = z.object({
  name: z.string().trim().min(2, 'Naziv nivoa mora imati najmanje 2 znaka').max(80),
  order: z.number().int().min(1, 'Redoslijed mora biti pozitivan broj').max(100),
  category: z.string().trim().max(60).nullable().optional(),
  color: z.string().regex(/^#[0-9A-Fa-f]{6}$/).default('#C2562B'),
  description: z.string().trim().max(500).nullable().optional(),
});

export type ProgressionLevelCatalogInput = z.infer<typeof progressionLevelCatalogSchema>;

export const awardCatalogSchema = z.object({
  name: z.string().trim().min(2, 'Naziv priznanja mora imati najmanje 2 znaka').max(120),
  description: z.string().trim().max(500).nullable().optional(),
  color: z.string().regex(/^#[0-9A-Fa-f]{6}$/).default('#B5832A'),
});

export type AwardCatalogInput = z.infer<typeof awardCatalogSchema>;

export const activityTypeCatalogSchema = z.object({
  name: z.string().trim().min(2, 'Naziv tipa aktivnosti mora imati najmanje 2 znaka').max(80),
  color: z.string().regex(/^#[0-9A-Fa-f]{6}$/).default('#2F5D50'),
  icon: z.string().trim().max(30).default('tent'),
});

export type ActivityTypeCatalogInput = z.infer<typeof activityTypeCatalogSchema>;
