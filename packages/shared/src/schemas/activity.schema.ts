import { z } from 'zod';
import {
  isNotFutureDate,
  isoDateSchema,
  optionalIsoDateSchema,
  participantRoleEnum,
} from './common.schema.js';

export const createActivitySchema = z
  .object({
    name: z
      .string({ required_error: 'Naziv aktivnosti je obavezan' })
      .trim()
      .min(2, 'Naziv aktivnosti mora imati najmanje 2 znaka')
      .max(150, 'Naziv aktivnosti može imati najviše 150 znakova'),
    activityTypeId: z.string().uuid('Odaberite tip aktivnosti'),
    startDate: isoDateSchema('Datum početka'),
    endDate: optionalIsoDateSchema('Datum završetka'),
    location: z.string().trim().max(150, 'Lokacija može imati najviše 150 znakova').nullable().optional(),
    description: z.string().trim().max(2000, 'Opis može imati najviše 2000 znakova').nullable().optional(),
    organizer: z.string().trim().max(150, 'Organizator može imati najviše 150 znakova').nullable().optional(),
  })
  .superRefine((data, ctx) => {
    if (data.endDate && data.endDate < data.startDate) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['endDate'],
        message: 'Datum završetka ne može biti prije datuma početka',
      });
    }
  });

export type CreateActivityInput = z.infer<typeof createActivitySchema>;

export const updateActivitySchema = createActivitySchema;

export const addActivityParticipantsSchema = z.object({
  participants: z
    .array(
      z.object({
        memberId: z.string().uuid('Neispravan ID člana'),
        role: participantRoleEnum.default('PARTICIPANT'),
        placement: z.string().trim().max(100).nullable().optional(),
        notes: z.string().trim().max(500).nullable().optional(),
      })
    )
    .min(1, 'Odaberite barem jednog učesnika'),
});

export type AddActivityParticipantsInput = z.infer<typeof addActivityParticipantsSchema>;

export const assignSkillSchema = z
  .object({
    memberId: z.string().uuid('Odaberite člana'),
    skillId: z.string().uuid('Odaberite vještarstvo'),
    achievedDate: isoDateSchema('Datum sticanja'),
    confirmedBy: z.string().trim().max(100, 'Ime potvrđivača je predugo').nullable().optional(),
    notes: z.string().trim().max(500).nullable().optional(),
  })
  .superRefine((data, ctx) => {
    if (!isNotFutureDate(data.achievedDate)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['achievedDate'],
        message: 'Datum sticanja vještarstva ne može biti u budućnosti',
      });
    }
  });

export type AssignSkillInput = z.infer<typeof assignSkillSchema>;

export const assignProgressionSchema = z
  .object({
    memberId: z.string().uuid('Odaberite člana'),
    levelId: z.string().uuid('Odaberite LZV nivo'),
    achievedDate: isoDateSchema('Datum sticanja'),
    overrideException: z.boolean().default(false),
    overrideReason: z.string().trim().max(300).nullable().optional(),
    notes: z.string().trim().max(500).nullable().optional(),
  })
  .superRefine((data, ctx) => {
    if (!isNotFutureDate(data.achievedDate)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['achievedDate'],
        message: 'Datum sticanja LZV nivoa ne može biti u budućnosti',
      });
    }
  });

export type AssignProgressionInput = z.infer<typeof assignProgressionSchema>;

export const assignAwardSchema = z
  .object({
    memberId: z.string().uuid('Odaberite člana'),
    awardId: z.string().uuid('Odaberite priznanje/odlikovanje'),
    awardedDate: isoDateSchema('Datum dodjele'),
    justification: z.string().trim().max(1000, 'Obrazloženje može imati najviše 1000 znakova').nullable().optional(),
  })
  .superRefine((data, ctx) => {
    if (!isNotFutureDate(data.awardedDate)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['awardedDate'],
        message: 'Datum dodjele priznanja ne može biti u budućnosti',
      });
    }
  });

export type AssignAwardInput = z.infer<typeof assignAwardSchema>;

export const assignRoleSchema = z
  .object({
    memberId: z.string().uuid('Odaberite člana'),
    roleId: z.string().uuid('Odaberite funkciju'),
    startDate: isoDateSchema('Datum početka funkcije'),
    endDate: optionalIsoDateSchema('Datum završetka funkcije'),
    notes: z.string().trim().max(500).nullable().optional(),
  })
  .superRefine((data, ctx) => {
    if (!isNotFutureDate(data.startDate)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['startDate'],
        message: 'Datum početka funkcije ne može biti u budućnosti',
      });
    }
    if (data.endDate && data.endDate < data.startDate) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['endDate'],
        message: 'Datum završetka funkcije ne može biti prije datuma početka',
      });
    }
  });

export type AssignRoleInput = z.infer<typeof assignRoleSchema>;
