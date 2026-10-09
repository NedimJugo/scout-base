import { z } from 'zod';

export const reportEntityEnum = z.enum([
  'members',
  'activities',
  'participations',
  'skills',
  'progression',
  'awards',
  'fees',
  'roles',
]);
export type ReportEntity = z.infer<typeof reportEntityEnum>;

export const reportOperatorEnum = z.enum([
  'eq',
  'neq',
  'contains',
  'startsWith',
  'gt',
  'gte',
  'lt',
  'lte',
  'between',
  'in',
  'isEmpty',
  'isNotEmpty',
  'thisYear',
  'last12Months',
  'last30Days',
]);
export type ReportOperator = z.infer<typeof reportOperatorEnum>;

export const reportAggregationEnum = z.enum(['count', 'sum', 'min', 'max', 'avg']);
export type ReportAggregation = z.infer<typeof reportAggregationEnum>;

export const reportChartTypeEnum = z.enum(['none', 'bar', 'pie', 'line']);
export type ReportChartType = z.infer<typeof reportChartTypeEnum>;

export interface ReportFieldDef {
  key: string;
  label: string;
  type: 'string' | 'number' | 'date' | 'boolean' | 'enum';
  enumValues?: Array<{ value: string; label: string }>;
  aggregatable?: boolean;
  groupable?: boolean;
}

export const REPORT_ENTITY_LABELS: Record<ReportEntity, string> = {
  members: 'Članovi',
  activities: 'Aktivnosti',
  participations: 'Učešća na aktivnostima',
  skills: 'Dodijeljena vještarstva',
  progression: 'Dodijeljeni LZV nivoi',
  awards: 'Priznanja i odlikovanja',
  fees: 'Članarine',
  roles: 'Funkcije članova',
};

/**
 * Whitelisted fields per entity — shared between FE Report Builder and BE SQL/query engine.
 * Backend validates all incoming JSON definitions strictly against this whitelist!
 */
export const REPORT_FIELD_WHITELIST: Record<ReportEntity, ReportFieldDef[]> = {
  members: [
    { key: 'fullName', label: 'Ime i prezime', type: 'string' },
    { key: 'firstName', label: 'Ime', type: 'string' },
    { key: 'lastName', label: 'Prezime', type: 'string' },
    {
      key: 'gender',
      label: 'Spol',
      type: 'enum',
      groupable: true,
      enumValues: [
        { value: 'MALE', label: 'Muški' },
        { value: 'FEMALE', label: 'Ženski' },
        { value: 'OTHER', label: 'Ostalo' },
      ],
    },
    { key: 'dateOfBirth', label: 'Datum rođenja', type: 'date' },
    { key: 'ageYears', label: 'Starost (godine)', type: 'number', aggregatable: true, groupable: true },
    { key: 'category', label: 'Kategorija', type: 'string', groupable: true },
    { key: 'unitName', label: 'Vod', type: 'string', groupable: true },
    { key: 'joinDate', label: 'Datum učlanjenja', type: 'date' },
    { key: 'active', label: 'Aktivan', type: 'boolean', groupable: true },
    { key: 'phone', label: 'Telefon', type: 'string' },
    { key: 'guardianSummary', label: 'Roditelj i kontakt', type: 'string' },
    { key: 'activityCount', label: 'Broj aktivnosti', type: 'number', aggregatable: true },
    { key: 'skillCount', label: 'Broj vještarstava', type: 'number', aggregatable: true },
    { key: 'progressionCount', label: 'Broj LZV nivoa', type: 'number', aggregatable: true },
    { key: 'awardCount', label: 'Broj priznanja', type: 'number', aggregatable: true },
    { key: 'currentRole', label: 'Trenutna funkcija', type: 'string', groupable: true },
    { key: 'dataProcessingConsent', label: 'Saglasnost (podaci)', type: 'boolean', groupable: true },
    { key: 'photoConsent', label: 'Saglasnost (foto)', type: 'boolean', groupable: true },
  ],
  activities: [
    { key: 'name', label: 'Naziv aktivnosti', type: 'string' },
    { key: 'activityTypeName', label: 'Tip aktivnosti', type: 'string', groupable: true },
    { key: 'startDate', label: 'Datum početka', type: 'date' },
    { key: 'endDate', label: 'Datum završetka', type: 'date' },
    { key: 'location', label: 'Lokacija', type: 'string', groupable: true },
    { key: 'organizer', label: 'Organizator', type: 'string', groupable: true },
    { key: 'participantCount', label: 'Broj učesnika', type: 'number', aggregatable: true },
  ],
  participations: [
    { key: 'memberFullName', label: 'Član', type: 'string' },
    { key: 'unitName', label: 'Vod', type: 'string', groupable: true },
    { key: 'category', label: 'Kategorija', type: 'string', groupable: true },
    { key: 'activityName', label: 'Aktivnost', type: 'string', groupable: true },
    { key: 'activityTypeName', label: 'Tip aktivnosti', type: 'string', groupable: true },
    { key: 'activityDate', label: 'Datum aktivnosti', type: 'date' },
    { key: 'role', label: 'Uloga', type: 'string', groupable: true },
    { key: 'placement', label: 'Plasman / Rezultat', type: 'string' },
    { key: 'memberPhone', label: 'Telefon člana', type: 'string' },
    { key: 'guardianSummary', label: 'Roditelj i kontakt', type: 'string' },
  ],
  skills: [
    { key: 'memberFullName', label: 'Član', type: 'string' },
    { key: 'unitName', label: 'Vod', type: 'string', groupable: true },
    { key: 'skillName', label: 'Vještarstvo', type: 'string', groupable: true },
    { key: 'achievedDate', label: 'Datum sticanja', type: 'date' },
    { key: 'confirmedBy', label: 'Potvrdio/la', type: 'string' },
  ],
  progression: [
    { key: 'memberFullName', label: 'Član', type: 'string' },
    { key: 'unitName', label: 'Vod', type: 'string', groupable: true },
    { key: 'levelName', label: 'LZV nivo', type: 'string', groupable: true },
    { key: 'levelOrder', label: 'Redni broj', type: 'number', aggregatable: true },
    { key: 'achievedDate', label: 'Datum sticanja', type: 'date' },
  ],
  awards: [
    { key: 'memberFullName', label: 'Član', type: 'string' },
    { key: 'unitName', label: 'Vod', type: 'string', groupable: true },
    { key: 'awardName', label: 'Priznanje / Odlikovanje', type: 'string', groupable: true },
    { key: 'awardedDate', label: 'Datum dodjele', type: 'date' },
    { key: 'justification', label: 'Obrazloženje', type: 'string' },
  ],
  fees: [
    { key: 'memberFullName', label: 'Član', type: 'string' },
    { key: 'unitName', label: 'Vod', type: 'string', groupable: true },
    { key: 'year', label: 'Godina', type: 'number', groupable: true },
    { key: 'amount', label: 'Iznos (KM)', type: 'number', aggregatable: true },
    { key: 'paidAmount', label: 'Uplaćeno (KM)', type: 'number', aggregatable: true },
    {
      key: 'status',
      label: 'Status',
      type: 'enum',
      groupable: true,
      enumValues: [
        { value: 'PAID', label: 'Plaćeno' },
        { value: 'PARTIAL', label: 'Djelimično' },
        { value: 'UNPAID', label: 'Neplaćeno' },
      ],
    },
    { key: 'paymentDate', label: 'Datum uplate', type: 'date' },
    { key: 'paymentMethod', label: 'Način plaćanja', type: 'string', groupable: true },
  ],
  roles: [
    { key: 'memberFullName', label: 'Član', type: 'string' },
    { key: 'unitName', label: 'Vod', type: 'string', groupable: true },
    { key: 'roleName', label: 'Funkcija', type: 'string', groupable: true },
    { key: 'startDate', label: 'Od datuma', type: 'date' },
    { key: 'endDate', label: 'Do datuma', type: 'date' },
    { key: 'isCurrent', label: 'Trenutno aktivna', type: 'boolean', groupable: true },
  ],
};

export const reportConditionSchema = z.object({
  field: z.string().min(1),
  operator: reportOperatorEnum,
  value: z.union([z.string(), z.number(), z.boolean(), z.array(z.string()), z.null()]).optional(),
  valueTo: z.union([z.string(), z.number(), z.null()]).optional(),
});

export type ReportCondition = z.infer<typeof reportConditionSchema>;

export const reportFilterGroupSchema = z.object({
  logic: z.enum(['AND', 'OR']).default('AND'),
  conditions: z.array(reportConditionSchema).default([]),
});

export type ReportFilterGroup = z.infer<typeof reportFilterGroupSchema>;

export const reportDefinitionSchema = z
  .object({
    entity: reportEntityEnum,
    columns: z.array(z.string().min(1)).min(1, 'Odaberite barem jednu kolonu'),
    filterGroups: z.array(reportFilterGroupSchema).default([]),
    groupLogic: z.enum(['AND', 'OR']).default('AND'),
    groupBy: z.string().nullable().optional(),
    aggregations: z
      .array(
        z.object({
          field: z.string().min(1),
          op: reportAggregationEnum,
          label: z.string().optional(),
        })
      )
      .default([]),
    sortBy: z.string().nullable().optional(),
    sortDir: z.enum(['asc', 'desc']).default('asc'),
    chartType: reportChartTypeEnum.default('none'),
    title: z.string().trim().max(150).optional(),
  })
  .superRefine((def, ctx) => {
    const allowedFields = new Set(REPORT_FIELD_WHITELIST[def.entity].map((f) => f.key));

    for (const col of def.columns) {
      if (!allowedFields.has(col)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['columns'],
          message: `Polje "${col}" nije dozvoljeno za entitet "${def.entity}"`,
        });
      }
    }

    for (let gi = 0; gi < def.filterGroups.length; gi++) {
      const group = def.filterGroups[gi];
      for (let ci = 0; ci < group.conditions.length; ci++) {
        const cond = group.conditions[ci];
        if (!allowedFields.has(cond.field)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['filterGroups', gi, 'conditions', ci, 'field'],
            message: `Filter polje "${cond.field}" nije dozvoljeno`,
          });
        }
      }
    }

    if (def.groupBy && !allowedFields.has(def.groupBy)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['groupBy'],
        message: `Polje za grupisanje "${def.groupBy}" nije dozvoljeno`,
      });
    }

    if (def.sortBy && !allowedFields.has(def.sortBy)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['sortBy'],
        message: `Polje za sortiranje "${def.sortBy}" nije dozvoljeno`,
      });
    }
  });

export type ReportDefinition = z.infer<typeof reportDefinitionSchema>;

export const saveReportTemplateSchema = z.object({
  name: z
    .string({ required_error: 'Naziv šablona je obavezan' })
    .trim()
    .min(2, 'Naziv šablona mora imati najmanje 2 znaka')
    .max(120),
  description: z.string().trim().max(400).nullable().optional(),
  definition: reportDefinitionSchema,
});

export type SaveReportTemplateInput = z.infer<typeof saveReportTemplateSchema>;
