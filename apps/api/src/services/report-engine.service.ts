import {
  calculateAge,
  FEE_STATUS_LABELS,
  formatBihPhoneDisplay,
  GENDER_LABELS,
  getCategoryForDob,
  PARTICIPANT_ROLE_LABELS,
  PAYMENT_METHOD_LABELS,
  REPORT_FIELD_WHITELIST,
  reportDefinitionSchema,
  toIsoDate,
  type ReportCondition,
  type ReportDefinition,
  type ReportFilterGroup,
} from '@scout-base/shared';
import type { AuthUser } from '../lib/auth.js';
import { canViewContacts, getUnitScopeFilter } from '../lib/privacy.js';
import { prisma } from '../lib/prisma.js';

export interface ReportExecutionResult {
  title: string;
  entity: ReportDefinition['entity'];
  columns: Array<{ key: string; label: string; type: string }>;
  rows: Array<Record<string, string | number | boolean | null>>;
  totalRows: number;
  grouped: boolean;
  chartData: Array<{ name: string; value: number }>;
  generatedAt: string;
}

type FlatRow = Record<string, string | number | boolean | null>;

function evaluateCondition(row: FlatRow, cond: ReportCondition): boolean {
  const rawVal = row[cond.field];
  const now = new Date();

  switch (cond.operator) {
    case 'isEmpty':
      return rawVal === null || rawVal === undefined || rawVal === '';
    case 'isNotEmpty':
      return rawVal !== null && rawVal !== undefined && rawVal !== '';
    case 'thisYear': {
      if (typeof rawVal !== 'string' || !rawVal) return false;
      return rawVal.startsWith(String(now.getUTCFullYear()));
    }
    case 'last12Months': {
      if (typeof rawVal !== 'string' || !rawVal) return false;
      const cutoff = new Date(Date.UTC(now.getUTCFullYear() - 1, now.getUTCMonth(), now.getUTCDate()));
      return rawVal >= cutoff.toISOString().slice(0, 10);
    }
    case 'last30Days': {
      if (typeof rawVal !== 'string' || !rawVal) return false;
      const cutoff = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
      return rawVal >= cutoff.toISOString().slice(0, 10);
    }
    case 'eq': {
      if (typeof rawVal === 'boolean') {
        return rawVal === (cond.value === true || cond.value === 'true');
      }
      if (typeof rawVal === 'number') {
        return rawVal === Number(cond.value);
      }
      return String(rawVal ?? '').toLowerCase() === String(cond.value ?? '').toLowerCase();
    }
    case 'neq': {
      if (typeof rawVal === 'boolean') {
        return rawVal !== (cond.value === true || cond.value === 'true');
      }
      if (typeof rawVal === 'number') {
        return rawVal !== Number(cond.value);
      }
      return String(rawVal ?? '').toLowerCase() !== String(cond.value ?? '').toLowerCase();
    }
    case 'contains':
      return String(rawVal ?? '')
        .toLowerCase()
        .includes(String(cond.value ?? '').toLowerCase());
    case 'startsWith':
      return String(rawVal ?? '')
        .toLowerCase()
        .startsWith(String(cond.value ?? '').toLowerCase());
    case 'gt':
      if (typeof rawVal === 'number') return rawVal > Number(cond.value);
      return String(rawVal ?? '') > String(cond.value ?? '');
    case 'gte':
      if (typeof rawVal === 'number') return rawVal >= Number(cond.value);
      return String(rawVal ?? '') >= String(cond.value ?? '');
    case 'lt':
      if (typeof rawVal === 'number') return rawVal < Number(cond.value);
      return String(rawVal ?? '') < String(cond.value ?? '');
    case 'lte':
      if (typeof rawVal === 'number') return rawVal <= Number(cond.value);
      return String(rawVal ?? '') <= String(cond.value ?? '');
    case 'between': {
      if (rawVal === null || rawVal === undefined || rawVal === '') return false;
      if (typeof rawVal === 'number') {
        return rawVal >= Number(cond.value) && rawVal <= Number(cond.valueTo);
      }
      const s = String(rawVal);
      return s >= String(cond.value ?? '') && s <= String(cond.valueTo ?? '');
    }
    case 'in': {
      const arr = Array.isArray(cond.value)
        ? cond.value
        : String(cond.value ?? '')
            .split(',')
            .map((v) => v.trim());
      return arr.map((v) => v.toLowerCase()).includes(String(rawVal ?? '').toLowerCase());
    }
    default:
      return true;
  }
}

function matchesFilterGroups(
  row: FlatRow,
  groups: ReportFilterGroup[],
  groupLogic: 'AND' | 'OR'
): boolean {
  const activeGroups = groups.filter((g) => g.conditions.length > 0);
  if (activeGroups.length === 0) return true;

  const evalGroup = (g: ReportFilterGroup) =>
    g.logic === 'AND'
      ? g.conditions.every((c) => evaluateCondition(row, c))
      : g.conditions.some((c) => evaluateCondition(row, c));

  return groupLogic === 'AND' ? activeGroups.every(evalGroup) : activeGroups.some(evalGroup);
}

async function fetchEntityRows(entity: ReportDefinition['entity'], user: AuthUser): Promise<FlatRow[]> {
  const showContacts = canViewContacts(user);
  const unitScope = getUnitScopeFilter(user);

  switch (entity) {
    case 'members': {
      const members = await prisma.member.findMany({
        where: { deletedAt: null, ...unitScope },
        include: {
          currentUnit: true,
          guardians: { include: { guardian: true } },
          roles: { where: { endDate: null }, include: { role: true } },
          _count: {
            select: { participations: true, skills: true, progressions: true, awards: true },
          },
        },
        orderBy: [{ lastName: 'asc' }, { firstName: 'asc' }],
      });

      return members.map((m) => {
        const age = calculateAge(m.dateOfBirth);
        const cat = getCategoryForDob(m.dateOfBirth);
        const guardianSummary = showContacts
          ? m.guardians
              .map((g) => `${g.guardian.firstName} ${g.guardian.lastName} (${formatBihPhoneDisplay(g.guardian.phone)})`)
              .join('; ')
          : 'Zaštićeno';

        return {
          fullName: `${m.firstName} ${m.lastName}`,
          firstName: m.firstName,
          lastName: m.lastName,
          gender: m.gender,
          dateOfBirth: toIsoDate(m.dateOfBirth),
          ageYears: age?.years ?? null,
          category: cat.label,
          unitName: m.currentUnit?.name ?? 'Bez voda',
          joinDate: toIsoDate(m.joinDate),
          active: m.active,
          phone: showContacts ? formatBihPhoneDisplay(m.phone) : 'Zaštićeno',
          guardianSummary,
          activityCount: m._count.participations,
          skillCount: m._count.skills,
          progressionCount: m._count.progressions,
          awardCount: m._count.awards,
          currentRole: m.roles.map((r) => r.role.name).join(', ') || '',
          dataProcessingConsent: m.dataProcessingConsent,
          photoConsent: m.photoConsent,
        };
      });
    }

    case 'activities': {
      const activities = await prisma.activity.findMany({
        include: { activityType: true, _count: { select: { participants: true } } },
        orderBy: { startDate: 'desc' },
      });
      return activities.map((a) => ({
        name: a.name,
        activityTypeName: a.activityType.name,
        startDate: toIsoDate(a.startDate),
        endDate: toIsoDate(a.endDate),
        location: a.location ?? '',
        organizer: a.organizer ?? '',
        participantCount: a._count.participants,
      }));
    }

    case 'participations': {
      const items = await prisma.activityParticipant.findMany({
        where: { member: { deletedAt: null, ...unitScope } },
        include: {
          member: { include: { currentUnit: true, guardians: { include: { guardian: true } } } },
          activity: { include: { activityType: true } },
        },
        orderBy: { activity: { startDate: 'desc' } },
      });
      return items.map((p) => ({
        memberFullName: `${p.member.firstName} ${p.member.lastName}`,
        unitName: p.member.currentUnit?.name ?? 'Bez voda',
        category: getCategoryForDob(p.member.dateOfBirth).label,
        activityName: p.activity.name,
        activityTypeName: p.activity.activityType.name,
        activityDate: toIsoDate(p.activity.startDate),
        role: PARTICIPANT_ROLE_LABELS[p.role],
        placement: p.placement ?? '',
        memberPhone: showContacts ? formatBihPhoneDisplay(p.member.phone) : 'Zaštićeno',
        guardianSummary: showContacts
          ? p.member.guardians
              .map((g) => `${g.guardian.firstName} ${g.guardian.lastName} (${formatBihPhoneDisplay(g.guardian.phone)})`)
              .join('; ')
          : 'Zaštićeno',
      }));
    }

    case 'skills': {
      const items = await prisma.memberSkill.findMany({
        where: { member: { deletedAt: null, ...unitScope } },
        include: { member: { include: { currentUnit: true } }, skill: true },
        orderBy: { achievedDate: 'desc' },
      });
      return items.map((ms) => ({
        memberFullName: `${ms.member.firstName} ${ms.member.lastName}`,
        unitName: ms.member.currentUnit?.name ?? 'Bez voda',
        skillName: ms.skill.name,
        achievedDate: toIsoDate(ms.achievedDate),
        confirmedBy: ms.confirmedBy ?? '',
      }));
    }

    case 'progression': {
      const items = await prisma.memberProgression.findMany({
        where: { member: { deletedAt: null, ...unitScope } },
        include: { member: { include: { currentUnit: true } }, level: true },
        orderBy: { achievedDate: 'desc' },
      });
      return items.map((mp) => ({
        memberFullName: `${mp.member.firstName} ${mp.member.lastName}`,
        unitName: mp.member.currentUnit?.name ?? 'Bez voda',
        levelName: mp.level.name,
        levelOrder: mp.level.order,
        achievedDate: toIsoDate(mp.achievedDate),
      }));
    }

    case 'awards': {
      const items = await prisma.memberAward.findMany({
        where: { member: { deletedAt: null, ...unitScope } },
        include: { member: { include: { currentUnit: true } }, award: true },
        orderBy: { awardedDate: 'desc' },
      });
      return items.map((ma) => ({
        memberFullName: `${ma.member.firstName} ${ma.member.lastName}`,
        unitName: ma.member.currentUnit?.name ?? 'Bez voda',
        awardName: ma.award.name,
        awardedDate: toIsoDate(ma.awardedDate),
        justification: ma.justification ?? '',
      }));
    }

    case 'fees': {
      const items = await prisma.membershipFee.findMany({
        where: { member: { deletedAt: null, ...unitScope } },
        include: { member: { include: { currentUnit: true } } },
        orderBy: [{ year: 'desc' }, { member: { lastName: 'asc' } }],
      });
      return items.map((f) => ({
        memberFullName: `${f.member.firstName} ${f.member.lastName}`,
        unitName: f.member.currentUnit?.name ?? 'Bez voda',
        year: f.year,
        amount: Number(f.amount),
        paidAmount: Number(f.paidAmount),
        status: f.status,
        paymentDate: toIsoDate(f.paymentDate),
        paymentMethod: f.paymentMethod ? PAYMENT_METHOD_LABELS[f.paymentMethod] : '',
      }));
    }

    case 'roles': {
      const items = await prisma.memberRole.findMany({
        where: { member: { deletedAt: null, ...unitScope } },
        include: { member: { include: { currentUnit: true } }, role: true },
        orderBy: { startDate: 'desc' },
      });
      return items.map((mr) => ({
        memberFullName: `${mr.member.firstName} ${mr.member.lastName}`,
        unitName: mr.member.currentUnit?.name ?? 'Bez voda',
        roleName: mr.role.name,
        startDate: toIsoDate(mr.startDate),
        endDate: toIsoDate(mr.endDate),
        isCurrent: mr.endDate === null,
      }));
    }
  }
}

export async function runDynamicReport(
  rawDef: unknown,
  user: AuthUser
): Promise<ReportExecutionResult> {
  const def = reportDefinitionSchema.parse(rawDef);
  const fieldDefs = REPORT_FIELD_WHITELIST[def.entity];
  const fieldMap = new Map(fieldDefs.map((f) => [f.key, f]));

  const allRows = await fetchEntityRows(def.entity, user);
  const filtered = allRows.filter((row) =>
    matchesFilterGroups(row, def.filterGroups, def.groupLogic)
  );

  // Format enum values nicely for display only AFTER filtering
  const formatDisplayVal = (key: string, val: string | number | boolean | null) => {
    if (key === 'gender' && typeof val === 'string' && val in GENDER_LABELS) {
      return GENDER_LABELS[val as keyof typeof GENDER_LABELS];
    }
    if (key === 'status' && typeof val === 'string' && val in FEE_STATUS_LABELS) {
      return FEE_STATUS_LABELS[val as keyof typeof FEE_STATUS_LABELS];
    }
    return val;
  };

  // Grouping + Aggregations
  if (def.groupBy) {
    const groupField = fieldMap.get(def.groupBy);
    const groups = new Map<string, FlatRow[]>();

    for (const row of filtered) {
      const rawKey = formatDisplayVal(def.groupBy, row[def.groupBy]);
      const key =
        rawKey === null || rawKey === undefined || rawKey === ''
          ? 'Nije određeno'
          : typeof rawKey === 'boolean'
            ? rawKey
              ? 'Da'
              : 'Ne'
            : String(rawKey);
      const bucket = groups.get(key) ?? [];
      bucket.push(row);
      groups.set(key, bucket);
    }

    const aggs =
      def.aggregations.length > 0
        ? def.aggregations
        : [{ field: def.groupBy, op: 'count' as const, label: 'Ukupno' }];

    const columns = [
      { key: def.groupBy, label: groupField?.label ?? def.groupBy, type: 'string' },
      ...aggs.map((a, idx) => ({
        key: `agg_${idx}`,
        label: a.label || `${a.op.toUpperCase()} (${fieldMap.get(a.field)?.label ?? a.field})`,
        type: 'number',
      })),
    ];

    const groupedRows: FlatRow[] = [];
    const chartData: Array<{ name: string; value: number }> = [];

    for (const [groupKey, bucket] of groups.entries()) {
      const outRow: FlatRow = { [def.groupBy]: groupKey };
      aggs.forEach((a, idx) => {
        const nums = bucket
          .map((r) => Number(r[a.field]))
          .filter((n) => !Number.isNaN(n));
        let val = 0;
        switch (a.op) {
          case 'count':
            val = bucket.length;
            break;
          case 'sum':
            val = Number(nums.reduce((s, n) => s + n, 0).toFixed(2));
            break;
          case 'min':
            val = nums.length ? Math.min(...nums) : 0;
            break;
          case 'max':
            val = nums.length ? Math.max(...nums) : 0;
            break;
          case 'avg':
            val = nums.length ? Number((nums.reduce((s, n) => s + n, 0) / nums.length).toFixed(2)) : 0;
            break;
        }
        outRow[`agg_${idx}`] = val;
        if (idx === 0) {
          chartData.push({ name: groupKey, value: val });
        }
      });
      groupedRows.push(outRow);
    }

    groupedRows.sort((a, b) => Number(b.agg_0 ?? 0) - Number(a.agg_0 ?? 0));
    chartData.sort((a, b) => b.value - a.value);

    return {
      title: def.title || 'Dinamički izvještaj',
      entity: def.entity,
      columns,
      rows: groupedRows,
      totalRows: groupedRows.length,
      grouped: true,
      chartData,
      generatedAt: new Date().toISOString(),
    };
  }

  // Non-grouped flat report
  if (def.sortBy) {
    const sortKey = def.sortBy;
    const dir = def.sortDir === 'desc' ? -1 : 1;
    filtered.sort((a, b) => {
      const va = a[sortKey];
      const vb = b[sortKey];
      if (va === vb) return 0;
      if (va === null || va === undefined) return 1;
      if (vb === null || vb === undefined) return -1;
      if (typeof va === 'number' && typeof vb === 'number') return (va - vb) * dir;
      return String(va).localeCompare(String(vb), 'bs') * dir;
    });
  }

  const columns = def.columns.map((key) => ({
    key,
    label: fieldMap.get(key)?.label ?? key,
    type: fieldMap.get(key)?.type ?? 'string',
  }));

  const projected = filtered.map((row) => {
    const out: FlatRow = {};
    for (const key of def.columns) {
      out[key] = formatDisplayVal(key, row[key] ?? null);
    }
    return out;
  });

  return {
    title: def.title || 'Dinamički izvještaj',
    entity: def.entity,
    columns,
    rows: projected,
    totalRows: projected.length,
    grouped: false,
    chartData: [],
    generatedAt: new Date().toISOString(),
  };
}

export interface PredefinedReportMeta {
  id: string;
  name: string;
  description: string;
  category: string;
  definition: ReportDefinition;
}

export function getPredefinedReports(): PredefinedReportMeta[] {
  return [
    {
      id: 'members-by-unit',
      name: 'Spisak aktivnih članova po vodovima',
      description: 'Operativni spisak aktivnih članova sa vodom, kategorijom i kontaktima za sedmične sastanke.',
      category: 'Operativa',
      definition: {
        entity: 'members',
        columns: ['unitName', 'fullName', 'category', 'ageYears', 'phone', 'guardianSummary'],
        filterGroups: [{ logic: 'AND', conditions: [{ field: 'active', operator: 'eq', value: true }] }],
        groupLogic: 'AND',
        groupBy: null,
        aggregations: [],
        sortBy: 'unitName',
        sortDir: 'asc',
        chartType: 'none',
        title: 'Spisak aktivnih članova po vodovima',
      },
    },
    {
      id: 'annual-troop-summary',
      name: 'Godišnji izvještaj odreda (Savezu)',
      description: 'Brojno stanje aktivnih članova grupisano po izviđačkim kategorijama uz zbirni graf.',
      category: 'Savez',
      definition: {
        entity: 'members',
        columns: ['category', 'fullName'],
        filterGroups: [{ logic: 'AND', conditions: [{ field: 'active', operator: 'eq', value: true }] }],
        groupLogic: 'AND',
        groupBy: 'category',
        aggregations: [
          { field: 'fullName', op: 'count', label: 'Broj aktivnih članova' },
          { field: 'activityCount', op: 'sum', label: 'Ukupno učešća' },
        ],
        sortBy: null,
        sortDir: 'desc',
        chartType: 'bar',
        title: 'Godišnji izvještaj odreda — brojno stanje po kategorijama',
      },
    },
    {
      id: 'activity-participants-contacts',
      name: 'Učesnici aktivnosti s kontaktima roditelja',
      description: 'Spisak učesnika na takmičenjima i logorovanjima s hitnim kontaktima roditelja/staratelja.',
      category: 'Aktivnosti',
      definition: {
        entity: 'participations',
        columns: ['activityName', 'activityDate', 'memberFullName', 'unitName', 'role', 'memberPhone', 'guardianSummary'],
        filterGroups: [],
        groupLogic: 'AND',
        groupBy: null,
        aggregations: [],
        sortBy: 'activityDate',
        sortDir: 'desc',
        chartType: 'none',
        title: 'Lista učesnika aktivnosti s kontaktima roditelja',
      },
    },
    {
      id: 'unpaid-fees',
      name: 'Dužnici članarine',
      description: 'Članovi čija članarina ima status Neplaćeno ili Djelimično plaćeno.',
      category: 'Finansije',
      definition: {
        entity: 'fees',
        columns: ['year', 'memberFullName', 'unitName', 'amount', 'paidAmount', 'status'],
        filterGroups: [
          { logic: 'AND', conditions: [{ field: 'status', operator: 'in', value: ['UNPAID', 'PARTIAL'] }] },
        ],
        groupLogic: 'AND',
        groupBy: null,
        aggregations: [],
        sortBy: 'year',
        sortDir: 'desc',
        chartType: 'none',
        title: 'Pregled dužnika članarine',
      },
    },
    {
      id: 'recent-awards-lzv',
      name: 'Dodijeljeni LZV nivoi u zadnjih 12 mjeseci',
      description: 'Pregled svih letova, zvijezda i vitezova dodijeljenih u posljednjoj godini.',
      category: 'Dodjele',
      definition: {
        entity: 'progression',
        columns: ['achievedDate', 'memberFullName', 'unitName', 'levelName'],
        filterGroups: [
          { logic: 'AND', conditions: [{ field: 'achievedDate', operator: 'last12Months' }] },
        ],
        groupLogic: 'AND',
        groupBy: null,
        aggregations: [],
        sortBy: 'achievedDate',
        sortDir: 'desc',
        chartType: 'none',
        title: 'Dodijeljeni LZV nivoi u zadnjih 12 mjeseci',
      },
    },
    {
      id: 'roles-history',
      name: 'Historija funkcija u odredu',
      description: 'Kompletna arhiva trenutnih i ranijih funkcija (Starješina, Načelnik, Vodnik, Predvodnik).',
      category: 'Upravljanje',
      definition: {
        entity: 'roles',
        columns: ['roleName', 'memberFullName', 'unitName', 'startDate', 'endDate', 'isCurrent'],
        filterGroups: [],
        groupLogic: 'AND',
        groupBy: null,
        aggregations: [],
        sortBy: 'startDate',
        sortDir: 'desc',
        chartType: 'none',
        title: 'Historija funkcija u odredu',
      },
    },
    {
      id: 'data-quality-audit',
      name: 'Kontrola kvaliteta podataka (nepotpuni profili)',
      description: 'Aktivni članovi kojima nedostaje kontakt roditelja, datum učlanjenja ili datum rođenja.',
      category: 'Kvalitet podataka',
      definition: {
        entity: 'members',
        columns: ['fullName', 'unitName', 'dateOfBirth', 'joinDate', 'phone', 'guardianSummary'],
        filterGroups: [
          { logic: 'AND', conditions: [{ field: 'active', operator: 'eq', value: true }] },
          {
            logic: 'OR',
            conditions: [
              { field: 'dateOfBirth', operator: 'isEmpty' },
              { field: 'joinDate', operator: 'isEmpty' },
              { field: 'guardianSummary', operator: 'isEmpty' },
            ],
          },
        ],
        groupLogic: 'AND',
        groupBy: null,
        aggregations: [],
        sortBy: 'fullName',
        sortDir: 'asc',
        chartType: 'none',
        title: 'Kontrola kvaliteta podataka — članovi s nepotpunim podacima',
      },
    },
  ];
}
