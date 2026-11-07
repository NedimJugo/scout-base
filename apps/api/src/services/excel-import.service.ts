import ExcelJS from 'exceljs';
import {
  getDefaultUnitNameForDob,
  normalizeBihPhone,
  normalizeName,
  PLACEHOLDER_VALUES,
  stripDiacritics,
} from '@scout-base/shared';
import type { Gender, GuardianRelation } from '@prisma/client';
import { prisma } from '../lib/prisma.js';
import { logAudit } from '../lib/audit.js';

export interface ParsedTimedItem {
  name: string;
  date: string | null;
}

export interface ImportReviewItem {
  sheet: string;
  row: number;
  subject: string;
  reason: string;
  severity: 'warning' | 'error' | 'info';
}

export interface ParsedMemberRow {
  rowNumber: number;
  legacyExcelId: number | null;
  firstName: string;
  lastName: string;
  nickname: string | null;
  rawFullName: string;
  gender: Gender;
  dateOfBirth: string | null;
  joinDate: string | null;
  phone: string | null;
  guardianName: string | null;
  guardianPhone: string | null;
  active: boolean;
  unitName: string | null;
  isManualUnitOverride: boolean;
  isHistorical: boolean;
}

export interface ImportSummary {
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

function cellToString(val: ExcelJS.CellValue): string {
  if (val === null || val === undefined) return '';
  if (val instanceof Date) {
    return val.toISOString().slice(0, 10);
  }
  if (typeof val === 'object') {
    if ('result' in val && val.result !== undefined) {
      return cellToString(val.result as ExcelJS.CellValue);
    }
    if ('richText' in val && Array.isArray(val.richText)) {
      return val.richText.map((r) => r.text).join('');
    }
    if ('text' in val && typeof val.text === 'string') {
      return val.text;
    }
    return '';
  }
  return String(val).trim();
}

function parseExcelDate(raw: string): string | null {
  const s = raw.trim();
  if (!s || PLACEHOLDER_VALUES.has(s.toLowerCase())) return null;
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) {
    const iso = s.slice(0, 10);
    const d = new Date(`${iso}T00:00:00Z`);
    if (!Number.isNaN(d.getTime()) && d.getUTCFullYear() > 1920) {
      return iso;
    }
    return null;
  }
  const dmy = /^(\d{1,2})\.(\d{1,2})\.(\d{4})\.?$/.exec(s);
  if (dmy) {
    const dd = dmy[1].padStart(2, '0');
    const mm = dmy[2].padStart(2, '0');
    const yyyy = dmy[3];
    return `${yyyy}-${mm}-${dd}`;
  }
  const parsed = new Date(s);
  if (!Number.isNaN(parsed.getTime()) && parsed.getUTCFullYear() > 1920) {
    return parsed.toISOString().slice(0, 10);
  }
  return null;
}

/**
 * Parses comma-separated items with optional parenthesized dates:
 * e.g. "Plivač (2024-08-06), Izletnik (2024-08-07)"
 * or "Prva zvijezda  (2023-11-25), Druga zvijezda  (2024-11-25)"
 */
export function parseTimedListString(input: string): ParsedTimedItem[] {
  if (!input.trim()) return [];
  const results: ParsedTimedItem[] = [];
  const regex = /([^,()]+?)(?:\s*\(([^)]+)\))?(?:,|$)/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(input)) !== null) {
    const rawName = match[1]?.trim().replace(/\s+/g, ' ');
    if (!rawName) continue;
    const rawDate = match[2]?.trim() ?? '';
    const parsedDate = rawDate ? parseExcelDate(rawDate) : null;
    results.push({ name: rawName, date: parsedDate });
  }
  return results;
}

function splitSurnameAndNickname(rawLastName: string): {
  lastName: string;
  nickname: string | null;
} {
  const parts = rawLastName.split(/\s+-\s+/);
  if (parts.length >= 2) {
    return {
      lastName: normalizeName(parts[0]),
      nickname: normalizeName(parts.slice(1).join(' - ')),
    };
  }
  return { lastName: normalizeName(rawLastName), nickname: null };
}

function parseGender(raw: string): Gender {
  const norm = stripDiacritics(raw);
  if (norm.startsWith('musk') || norm === 'm') return 'MALE';
  if (norm.startsWith('zensk') || norm === 'z' || norm === 'f') return 'FEMALE';
  return 'OTHER';
}

function normalizeUnitName(raw: string): string | null {
  const cleaned = raw.trim();
  if (!cleaned || PLACEHOLDER_VALUES.has(cleaned.toLowerCase())) return null;
  const norm = stripDiacritics(cleaned);
  if (norm.includes('zvjezd')) return 'Zvjezdice';
  if (norm.includes('orlov')) return 'Orlovi';
  if (norm.includes('lastav')) return 'Lastavice';
  if (norm.includes('vidr')) return 'Vidre';
  return normalizeName(cleaned);
}

function getWorksheetByFuzzyName(wb: ExcelJS.Workbook, candidates: string[]): ExcelJS.Worksheet | undefined {
  for (const name of candidates) {
    const exact = wb.getWorksheet(name);
    if (exact) return exact;
  }
  const normalizedCandidates = candidates.map(stripDiacritics);
  return wb.worksheets.find((ws) => normalizedCandidates.includes(stripDiacritics(ws.name)));
}

function readSheetRows(ws: ExcelJS.Worksheet | undefined): string[][] {
  if (!ws) return [];
  const rows: string[][] = [];
  ws.eachRow((row, rowNumber) => {
    if (rowNumber === 1) return; // skip header
    const values: string[] = [];
    const maxCol = Math.max(row.cellCount, 15);
    for (let c = 1; c <= maxCol; c++) {
      values.push(cellToString(row.getCell(c).value));
    }
    if (values.some((v) => v !== '')) {
      rows.push(values);
    }
  });
  return rows;
}

function levenshtein(a: string, b: string): number {
  const dp: number[][] = Array.from({ length: a.length + 1 }, () =>
    Array<number>(b.length + 1).fill(0)
  );
  for (let i = 0; i <= a.length; i++) dp[i][0] = i;
  for (let j = 0; j <= b.length; j++) dp[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
    }
  }
  return dp[a.length][b.length];
}

interface ParsedWorkbookData {
  members: ParsedMemberRow[];
  activities: Array<{ rowNumber: number; name: string; date: string | null }>;
  roles: string[];
  skills: string[];
  progressionLevels: Array<{ name: string; order: number }>;
  awards: string[];
  memberActivities: Array<{ rowNumber: number; memberName: string; activityName: string }>;
  memberSkills: Array<{ rowNumber: number; memberName: string; items: ParsedTimedItem[] }>;
  memberProgressions: Array<{ rowNumber: number; memberName: string; items: ParsedTimedItem[] }>;
  memberAwards: Array<{ rowNumber: number; memberName: string; items: ParsedTimedItem[] }>;
  flagged: ImportReviewItem[];
}

export async function parseScoutBaseWorkbook(buffer: Buffer): Promise<ParsedWorkbookData> {
  const wb = new ExcelJS.Workbook();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  await wb.xlsx.load(buffer as unknown as ArrayBuffer);

  const flagged: ImportReviewItem[] = [];

  // 1. Clanovi
  const membersWs = getWorksheetByFuzzyName(wb, ['Clanovi', 'Članovi']);
  const memberRows = readSheetRows(membersWs);
  const members: ParsedMemberRow[] = [];

  memberRows.forEach((cols, idx) => {
    const rowNumber = idx + 2;
    const rawId = cols[0];
    const rawFirst = cols[1];
    const rawLast = cols[2];
    const rawGender = cols[3];
    const rawDob = cols[4];
    const rawJoin = cols[5];
    const rawPhone = cols[7];
    const rawGuardianName = cols[8];
    const rawGuardianPhone = cols[9];
    const rawActive = cols[10];
    const rawUnit = cols[12];

    if (!rawFirst && !rawLast) return;

    const firstName = normalizeName(rawFirst);
    const { lastName, nickname } = splitSurnameAndNickname(rawLast);
    const legacyExcelId = /^\d+$/.test(rawId) ? Number(rawId) : null;
    const gender = parseGender(rawGender);
    if (!rawGender.trim()) {
      flagged.push({
        sheet: 'Clanovi',
        row: rowNumber,
        subject: `${firstName} ${lastName}`,
        reason: 'Nedostaje spol u Excelu — postavljeno na "Ostalo" za ručnu provjeru.',
        severity: 'warning',
      });
    }

    const dateOfBirth = parseExcelDate(rawDob);
    const joinDate = parseExcelDate(rawJoin);
    if (!dateOfBirth) {
      flagged.push({
        sheet: 'Clanovi',
        row: rowNumber,
        subject: `${firstName} ${lastName}`,
        reason: 'Nedostaje datum rođenja (u Excelu je uzrokovao grešku "126 godina").',
        severity: 'info',
      });
    }

    const phone = normalizeBihPhone(rawPhone);
    if (rawPhone && !PLACEHOLDER_VALUES.has(rawPhone.toLowerCase()) && !phone) {
      flagged.push({
        sheet: 'Clanovi',
        row: rowNumber,
        subject: `${firstName} ${lastName}`,
        reason: `Neispravan format telefona "${rawPhone}" — preskočen za ručnu ispravku.`,
        severity: 'warning',
      });
    }

    const cleanGuardianName =
      rawGuardianName && !PLACEHOLDER_VALUES.has(rawGuardianName.toLowerCase())
        ? normalizeName(rawGuardianName)
        : null;
    const guardianPhone = normalizeBihPhone(rawGuardianPhone);
    if (
      rawGuardianPhone &&
      !PLACEHOLDER_VALUES.has(rawGuardianPhone.toLowerCase()) &&
      !guardianPhone
    ) {
      flagged.push({
        sheet: 'Clanovi',
        row: rowNumber,
        subject: `${firstName} ${lastName}`,
        reason: `Neispravan format telefona roditelja "${rawGuardianPhone}".`,
        severity: 'warning',
      });
    }

    const active = stripDiacritics(rawActive) !== 'ne';
    const explicitUnit = normalizeUnitName(rawUnit);
    const recommendedUnit = dateOfBirth ? getDefaultUnitNameForDob(dateOfBirth) : null;
    const unitName = explicitUnit ?? recommendedUnit;
    const isManualUnitOverride = Boolean(
      explicitUnit && recommendedUnit && explicitUnit !== recommendedUnit
    );
    const isHistorical = !dateOfBirth && !phone && !cleanGuardianName;

    members.push({
      rowNumber,
      legacyExcelId,
      firstName,
      lastName,
      nickname,
      rawFullName: `${rawFirst} ${rawLast}`.trim().replace(/\s+/g, ' '),
      gender,
      dateOfBirth,
      joinDate,
      phone,
      guardianName: cleanGuardianName,
      guardianPhone,
      active: isHistorical ? false : active,
      unitName,
      isManualUnitOverride,
      isHistorical,
    });
  });

  // Detect duplicate name+DOB or likely duplicate nickname entries inside Clanovi
  const bySimpleName = new Map<string, ParsedMemberRow[]>();
  for (const m of members) {
    const key = stripDiacritics(`${m.firstName} ${m.lastName}`);
    const list = bySimpleName.get(key) ?? [];
    list.push(m);
    bySimpleName.set(key, list);
  }
  for (const [, dupes] of bySimpleName.entries()) {
    if (dupes.length > 1) {
      flagged.push({
        sheet: 'Clanovi',
        row: dupes[1].rowNumber,
        subject: `${dupes[0].firstName} ${dupes[0].lastName}`,
        reason: `Mogući duplikat člana u redovima ${dupes.map((d) => d.rowNumber).join(', ')} (npr. unos s nadimkom i bez nadimka). Provjeriti i po potrebi spojiti.`,
        severity: 'warning',
      });
    }
  }

  // 2. Aktivnosti
  const activitiesWs = getWorksheetByFuzzyName(wb, ['Aktivnosti']);
  const activities = readSheetRows(activitiesWs)
    .map((cols, idx) => ({
      rowNumber: idx + 2,
      name: cols[1]?.trim().replace(/\s+/g, ' ') ?? '',
      date: parseExcelDate(cols[2] ?? ''),
    }))
    .filter((a) => a.name.length > 0);

  // 3. Role
  const rolesWs = getWorksheetByFuzzyName(wb, ['Role']);
  const roles = readSheetRows(rolesWs)
    .map((cols) => cols[1]?.trim())
    .filter((v): v is string => Boolean(v));

  // 4. Vještarstva
  const skillsWs = getWorksheetByFuzzyName(wb, ['Vještarstva', 'Vjestarstva']);
  const skills = readSheetRows(skillsWs)
    .map((cols) => cols[1]?.trim())
    .filter((v): v is string => Boolean(v));

  // 5. LZV
  const lzvWs = getWorksheetByFuzzyName(wb, ['LZV']);
  const progressionLevels = readSheetRows(lzvWs)
    .map((cols, idx) => ({
      order: /^\d+$/.test(cols[0]) ? Number(cols[0]) : idx + 1,
      name: cols[1]?.trim().replace(/\s+/g, ' ') ?? '',
    }))
    .filter((l) => l.name.length > 0);

  // 6. PriznanjaOdlikovanja
  const awardsWs = getWorksheetByFuzzyName(wb, ['PriznanjaOdlikovanja', 'Priznanja']);
  const awards = readSheetRows(awardsWs)
    .map((cols) => cols[1]?.trim().replace(/\s+/g, ' '))
    .filter((v): v is string => Boolean(v));

  // 7. ClanoviAktivnosti
  const caWs = getWorksheetByFuzzyName(wb, ['ClanoviAktivnosti']);
  const memberActivities = readSheetRows(caWs)
    .map((cols, idx) => ({
      rowNumber: idx + 2,
      memberName: cols[0]?.trim().replace(/\s+/g, ' ') ?? '',
      activityName: cols[1]?.trim().replace(/\s+/g, ' ') ?? '',
    }))
    .filter((r) => r.memberName && r.activityName);

  // 8. ClanoviVjestarstva
  const cvWs = getWorksheetByFuzzyName(wb, ['ClanoviVjestarstva']);
  const memberSkills = readSheetRows(cvWs)
    .map((cols, idx) => ({
      rowNumber: idx + 2,
      memberName: cols[0]?.trim().replace(/\s+/g, ' ') ?? '',
      items: parseTimedListString(cols[1] ?? ''),
    }))
    .filter((r) => r.memberName && r.items.length > 0);

  // 9. ClanoviLZV
  const clzvWs = getWorksheetByFuzzyName(wb, ['ClanoviLZV']);
  const memberProgressions = readSheetRows(clzvWs)
    .map((cols, idx) => ({
      rowNumber: idx + 2,
      memberName: cols[0]?.trim().replace(/\s+/g, ' ') ?? '',
      items: parseTimedListString(cols[1] ?? ''),
    }))
    .filter((r) => r.memberName && r.items.length > 0);

  // 10. ClanoviPO
  const cpoWs = getWorksheetByFuzzyName(wb, ['ClanoviPO']);
  const memberAwards = readSheetRows(cpoWs)
    .map((cols, idx) => ({
      rowNumber: idx + 2,
      memberName: cols[0]?.trim().replace(/\s+/g, ' ') ?? '',
      items: parseTimedListString(cols[1] ?? ''),
    }))
    .filter((r) => r.memberName && r.items.length > 0);

  return {
    members,
    activities,
    roles,
    skills,
    progressionLevels,
    awards,
    memberActivities,
    memberSkills,
    memberProgressions,
    memberAwards,
    flagged,
  };
}

interface MemberLookupEntry {
  id?: string;
  rawFullName: string;
  cleanFullName: string;
  normRaw: string;
  normClean: string;
}

function matchMemberByName(
  targetName: string,
  entries: MemberLookupEntry[]
):
  | { status: 'exact'; entry: MemberLookupEntry }
  | { status: 'ambiguous'; candidates: string[] }
  | { status: 'near_miss'; suggestion: string }
  | { status: 'not_found' } {
  const normTarget = stripDiacritics(targetName.replace(/\s+/g, ' '));

  // 1. Exact raw match (handles names with nicknames, e.g. "Mirsad Delić - Mido")
  const exactRaw = entries.filter((e) => e.normRaw === normTarget);
  if (exactRaw.length === 1) return { status: 'exact', entry: exactRaw[0] };
  if (exactRaw.length > 1) {
    return { status: 'ambiguous', candidates: exactRaw.map((e) => e.rawFullName) };
  }

  // 2. Exact clean match (firstName + lastName without nickname)
  const exactClean = entries.filter((e) => e.normClean === normTarget);
  if (exactClean.length === 1) return { status: 'exact', entry: exactClean[0] };
  if (exactClean.length > 1) {
    return { status: 'ambiguous', candidates: exactClean.map((e) => e.rawFullName) };
  }

  // 3. Check near-miss (Levenshtein <= 2, e.g. "Amra Hadžiahmetović" vs "Amna Hadžiahmetović") — do NOT guess!
  let closest: { entry: MemberLookupEntry; dist: number } | null = null;
  for (const e of entries) {
    const d = Math.min(levenshtein(normTarget, e.normRaw), levenshtein(normTarget, e.normClean));
    if (d > 0 && d <= 2 && (!closest || d < closest.dist)) {
      closest = { entry: e, dist: d };
    }
  }
  if (closest) {
    return { status: 'near_miss', suggestion: closest.entry.rawFullName };
  }

  return { status: 'not_found' };
}

export async function previewExcelImport(buffer: Buffer): Promise<ImportSummary> {
  const parsed = await parseScoutBaseWorkbook(buffer);
  const flagged = [...parsed.flagged];

  const lookup: MemberLookupEntry[] = parsed.members.map((m) => ({
    rawFullName: m.rawFullName,
    cleanFullName: `${m.firstName} ${m.lastName}`,
    normRaw: stripDiacritics(m.rawFullName),
    normClean: stripDiacritics(`${m.firstName} ${m.lastName}`),
  }));

  let skipped = 0;
  let historicalCreated = 0;

  const checkRelations = (
    sheet: string,
    rows: Array<{ rowNumber: number; memberName: string }>,
    allowHistoricalFallback: boolean
  ) => {
    for (const r of rows) {
      const m = matchMemberByName(r.memberName, lookup);
      if (m.status === 'exact') continue;
      if (m.status === 'ambiguous') {
        skipped++;
        flagged.push({
          sheet,
          row: r.rowNumber,
          subject: r.memberName,
          reason: `Ime nije jednoznačno — pronađeno više članova: ${m.candidates.join(', ')}.`,
          severity: 'error',
        });
      } else if (m.status === 'near_miss') {
        skipped++;
        flagged.push({
          sheet,
          row: r.rowNumber,
          subject: r.memberName,
          reason: `Ime nije tačno pronađeno, ali je vrlo slično članu "${m.suggestion}". Potrebna ručna provjera (sistem ne pogađa).`,
          severity: 'warning',
        });
      } else if (allowHistoricalFallback) {
        historicalCreated++;
        flagged.push({
          sheet,
          row: r.rowNumber,
          subject: r.memberName,
          reason: 'Član ne postoji u sheetu Clanovi — bit će uvezen kao historijski (neaktivni) član.',
          severity: 'info',
        });
      } else {
        skipped++;
        flagged.push({
          sheet,
          row: r.rowNumber,
          subject: r.memberName,
          reason: 'Član nije pronađen u sheetu Clanovi — red preskočen.',
          severity: 'error',
        });
      }
    }
  };

  checkRelations('ClanoviAktivnosti', parsed.memberActivities, false);
  checkRelations('ClanoviVjestarstva', parsed.memberSkills, false);
  checkRelations('ClanoviLZV', parsed.memberProgressions, false);
  checkRelations('ClanoviPO', parsed.memberAwards, true);

  return {
    dryRun: true,
    counts: {
      membersImported: parsed.members.length,
      historicalMembersCreated: historicalCreated,
      guardiansLinked: parsed.members.filter((m) => m.guardianName && m.guardianPhone).length,
      activitiesImported: parsed.activities.length,
      participationsImported: parsed.memberActivities.length,
      skillsImported: parsed.skills.length,
      memberSkillsImported: parsed.memberSkills.reduce((acc, s) => acc + s.items.length, 0),
      progressionLevelsImported: parsed.progressionLevels.length,
      memberProgressionsImported: parsed.memberProgressions.reduce((acc, s) => acc + s.items.length, 0),
      awardsImported: parsed.awards.length,
      memberAwardsImported: parsed.memberAwards.reduce((acc, s) => acc + s.items.length, 0),
      rolesImported: parsed.roles.length,
      skipped,
      flaggedForReview: flagged.length,
    },
    flaggedItems: flagged,
    previewMembers: parsed.members.slice(0, 25).map((m) => ({
      legacyExcelId: m.legacyExcelId,
      fullName: m.nickname ? `${m.firstName} ${m.lastName} (${m.nickname})` : `${m.firstName} ${m.lastName}`,
      dateOfBirth: m.dateOfBirth,
      phone: m.phone,
      unitName: m.unitName,
      active: m.active,
      isHistorical: m.isHistorical,
    })),
  };
}

export async function commitExcelImport(buffer: Buffer, userId?: string): Promise<ImportSummary> {
  const parsed = await parseScoutBaseWorkbook(buffer);
  const flagged = [...parsed.flagged];

  // Ensure default units & activity types exist
  const defaultUnits = [
    { name: 'Zvjezdice', minAge: 4, maxAge: 6, color: '#D4A017', icon: 'star' },
    { name: 'Orlovi', minAge: 7, maxAge: 11, color: '#8C5327', icon: 'bird' },
    { name: 'Lastavice', minAge: 12, maxAge: 14, color: '#2F6F73', icon: 'feather' },
    { name: 'Vidre', minAge: 15, maxAge: 18, color: '#1F3D2B', icon: 'waves' },
  ];
  const unitMap = new Map<string, string>();
  for (const u of defaultUnits) {
    const unit = await prisma.unit.upsert({
      where: { name: u.name },
      update: {},
      create: u,
    });
    unitMap.set(stripDiacritics(unit.name), unit.id);
  }

  const defaultCompType = await prisma.activityType.upsert({
    where: { name: 'Takmičenje' },
    update: {},
    create: { name: 'Takmičenje', color: '#C2562B', icon: 'trophy' },
  });

  // Upsert catalogs
  let rolesImported = 0;
  for (const roleName of parsed.roles) {
    const isUnique = ['Starješina', 'Načelnik/ca'].includes(roleName);
    await prisma.role.upsert({
      where: { name: roleName },
      update: {},
      create: { name: roleName, isUniqueActive: isUnique },
    });
    rolesImported++;
  }

  const skillMap = new Map<string, string>();
  for (const skillName of parsed.skills) {
    const s = await prisma.skill.upsert({
      where: { name: skillName },
      update: {},
      create: { name: skillName, category: 'Opće vještarstvo', color: '#4B6B4F', icon: 'compass' },
    });
    skillMap.set(stripDiacritics(s.name), s.id);
  }

  const levelMap = new Map<string, string>();
  for (const lvl of parsed.progressionLevels) {
    const category = lvl.order <= 3 ? 'Poletarci i pčelice' : 'Izviđači';
    const record = await prisma.progressionLevel.upsert({
      where: { name: lvl.name },
      update: {},
      create: {
        name: lvl.name,
        order: lvl.order,
        category,
        color: lvl.order <= 3 ? '#6B7F4E' : '#C2562B',
      },
    });
    levelMap.set(stripDiacritics(record.name), record.id);
  }

  const awardMap = new Map<string, string>();
  for (const awardName of parsed.awards) {
    const record = await prisma.award.upsert({
      where: { name: awardName },
      update: {},
      create: { name: awardName, color: '#B5832A' },
    });
    awardMap.set(stripDiacritics(record.name), record.id);
  }

  // Upsert Activities
  const activityMap = new Map<string, string>();
  let activitiesImported = 0;
  for (const act of parsed.activities) {
    const existing = await prisma.activity.findFirst({ where: { name: act.name } });
    const record =
      existing ??
      (await prisma.activity.create({
        data: {
          name: act.name,
          activityTypeId: defaultCompType.id,
          startDate: new Date(`${act.date ?? '2024-01-01'}T00:00:00Z`),
          location: act.name.replace(/^Takmičenje\s+/i, '') || null,
        },
      }));
    activityMap.set(stripDiacritics(record.name), record.id);
    activitiesImported++;
  }

  // Import Members & Guardians (deduplicated by phone!)
  const lookup: MemberLookupEntry[] = [];
  let membersImported = 0;
  let guardiansLinked = 0;

  for (const m of parsed.members) {
    const unitId = m.unitName ? unitMap.get(stripDiacritics(m.unitName)) ?? null : null;

    let memberRecord = m.legacyExcelId
      ? await prisma.member.findUnique({ where: { legacyExcelId: m.legacyExcelId } })
      : null;

    if (!memberRecord) {
      memberRecord = await prisma.member.create({
        data: {
          legacyExcelId: m.legacyExcelId,
          firstName: m.firstName,
          lastName: m.lastName,
          nickname: m.nickname,
          gender: m.gender,
          dateOfBirth: m.dateOfBirth ? new Date(`${m.dateOfBirth}T00:00:00Z`) : null,
          joinDate: m.joinDate ? new Date(`${m.joinDate}T00:00:00Z`) : null,
          phone: m.phone,
          active: m.active,
          isHistorical: m.isHistorical,
          currentUnitId: unitId,
        },
      });
      membersImported++;

      if (unitId) {
        await prisma.memberUnitHistory.create({
          data: {
            memberId: memberRecord.id,
            unitId,
            startDate: new Date(`${m.joinDate ?? '2024-01-01'}T00:00:00Z`),
            isManualOverride: m.isManualUnitOverride,
            notes: 'Uvezeno iz Excel evidencije',
          },
        });
      }
    }

    lookup.push({
      id: memberRecord.id,
      rawFullName: m.rawFullName,
      cleanFullName: `${m.firstName} ${m.lastName}`,
      normRaw: stripDiacritics(m.rawFullName),
      normClean: stripDiacritics(`${m.firstName} ${m.lastName}`),
    });

    // Link Guardian if present
    if (m.guardianName && m.guardianPhone) {
      const parts = m.guardianName.split(' ');
      const gFirst = parts[0] || m.guardianName;
      const gLast = parts.slice(1).join(' ') || m.lastName;

      let guardian = await prisma.guardian.findFirst({ where: { phone: m.guardianPhone } });
      if (!guardian) {
        guardian = await prisma.guardian.create({
          data: { firstName: gFirst, lastName: gLast, phone: m.guardianPhone },
        });
      }

      const relation: GuardianRelation = 'GUARDIAN';
      await prisma.memberGuardian.upsert({
        where: {
          memberId_guardianId: { memberId: memberRecord.id, guardianId: guardian.id },
        },
        update: {},
        create: { memberId: memberRecord.id, guardianId: guardian.id, relation },
      });
      guardiansLinked++;
    }
  }

  let skipped = 0;
  let participationsImported = 0;
  for (const ca of parsed.memberActivities) {
    const matched = matchMemberByName(ca.memberName, lookup);
    const actId = activityMap.get(stripDiacritics(ca.activityName));
    if (matched.status !== 'exact' || !matched.entry.id || !actId) {
      skipped++;
      flagged.push({
        sheet: 'ClanoviAktivnosti',
        row: ca.rowNumber,
        subject: ca.memberName,
        reason:
          matched.status === 'near_miss'
            ? `Slično imenu "${matched.suggestion}" — preskočeno za ručnu provjeru.`
            : 'Član ili aktivnost nisu jednoznačno pronađeni.',
        severity: 'warning',
      });
      continue;
    }
    await prisma.activityParticipant.upsert({
      where: { memberId_activityId: { memberId: matched.entry.id, activityId: actId } },
      update: {},
      create: { memberId: matched.entry.id, activityId: actId, role: 'PARTICIPANT' },
    });
    participationsImported++;
  }

  let memberSkillsImported = 0;
  for (const cv of parsed.memberSkills) {
    const matched = matchMemberByName(cv.memberName, lookup);
    if (matched.status !== 'exact' || !matched.entry.id) {
      skipped++;
      flagged.push({
        sheet: 'ClanoviVjestarstva',
        row: cv.rowNumber,
        subject: cv.memberName,
        reason: 'Član nije jednoznačno pronađen za dodjelu vještarstva.',
        severity: 'warning',
      });
      continue;
    }
    for (const item of cv.items) {
      let skillId = skillMap.get(stripDiacritics(item.name));
      if (!skillId) {
        const created = await prisma.skill.create({ data: { name: item.name } });
        skillId = created.id;
        skillMap.set(stripDiacritics(item.name), skillId);
      }
      await prisma.memberSkill.upsert({
        where: { memberId_skillId: { memberId: matched.entry.id, skillId } },
        update: {},
        create: {
          memberId: matched.entry.id,
          skillId,
          achievedDate: new Date(`${item.date ?? '2024-01-01'}T00:00:00Z`),
        },
      });
      memberSkillsImported++;
    }
  }

  let memberProgressionsImported = 0;
  for (const cl of parsed.memberProgressions) {
    const matched = matchMemberByName(cl.memberName, lookup);
    if (matched.status !== 'exact' || !matched.entry.id) {
      skipped++;
      flagged.push({
        sheet: 'ClanoviLZV',
        row: cl.rowNumber,
        subject: cl.memberName,
        reason: 'Član nije jednoznačno pronađen za dodjelu LZV nivoa.',
        severity: 'warning',
      });
      continue;
    }
    for (const item of cl.items) {
      const levelId = levelMap.get(stripDiacritics(item.name));
      if (!levelId) {
        skipped++;
        flagged.push({
          sheet: 'ClanoviLZV',
          row: cl.rowNumber,
          subject: `${cl.memberName} → ${item.name}`,
          reason: `LZV nivo "${item.name}" ne postoji u šifarniku.`,
          severity: 'warning',
        });
        continue;
      }
      await prisma.memberProgression.upsert({
        where: { memberId_levelId: { memberId: matched.entry.id, levelId } },
        update: {},
        create: {
          memberId: matched.entry.id,
          levelId,
          achievedDate: new Date(`${item.date ?? '2024-01-01'}T00:00:00Z`),
          isOverride: true,
          overrideReason: 'Historijski import iz Excela',
        },
      });
      memberProgressionsImported++;
    }
  }

  let memberAwardsImported = 0;
  let historicalMembersCreated = 0;
  for (const cpo of parsed.memberAwards) {
    const matched = matchMemberByName(cpo.memberName, lookup);
    let memberId: string | undefined;

    if (matched.status === 'exact') {
      memberId = matched.entry.id;
    } else if (matched.status === 'near_miss') {
      skipped++;
      flagged.push({
        sheet: 'ClanoviPO',
        row: cpo.rowNumber,
        subject: cpo.memberName,
        reason: `Moguća greška u imenu: slično članu "${matched.suggestion}". Preskočeno za ručnu provjeru.`,
        severity: 'warning',
      });
      continue;
    } else if (matched.status === 'ambiguous') {
      skipped++;
      flagged.push({
        sheet: 'ClanoviPO',
        row: cpo.rowNumber,
        subject: cpo.memberName,
        reason: `Više podudaranja (${matched.candidates.join(', ')}) — potrebna ručna provjera.`,
        severity: 'error',
      });
      continue;
    } else {
      // Historical / former honored member not in Clanovi -> import as inactive historical member
      const nameParts = cpo.memberName.split(' ');
      const first = normalizeName(nameParts[0] || cpo.memberName);
      const rest = nameParts.slice(1).join(' ') || 'Nepoznato';
      const { lastName, nickname } = splitSurnameAndNickname(rest);
      const createdHist = await prisma.member.create({
        data: {
          firstName: first,
          lastName,
          nickname,
          gender: 'OTHER',
          active: false,
          isHistorical: true,
          notes: 'Historijski / odlikovani član uvezen iz sheeta ClanoviPO',
        },
      });
      memberId = createdHist.id;
      historicalMembersCreated++;
      lookup.push({
        id: createdHist.id,
        rawFullName: cpo.memberName,
        cleanFullName: `${first} ${lastName}`,
        normRaw: stripDiacritics(cpo.memberName),
        normClean: stripDiacritics(`${first} ${lastName}`),
      });
    }

    if (!memberId) continue;

    for (const item of cpo.items) {
      let awardId = awardMap.get(stripDiacritics(item.name));
      if (!awardId) {
        const created = await prisma.award.create({ data: { name: item.name } });
        awardId = created.id;
        awardMap.set(stripDiacritics(item.name), awardId);
      }
      await prisma.memberAward.upsert({
        where: { memberId_awardId: { memberId, awardId } },
        update: {},
        create: {
          memberId,
          awardId,
          awardedDate: new Date(`${item.date ?? '2000-01-01'}T00:00:00Z`),
        },
      });
      memberAwardsImported++;
    }
  }

  const summary: ImportSummary = {
    dryRun: false,
    counts: {
      membersImported,
      historicalMembersCreated,
      guardiansLinked,
      activitiesImported,
      participationsImported,
      skillsImported: skillMap.size,
      memberSkillsImported,
      progressionLevelsImported: levelMap.size,
      memberProgressionsImported,
      awardsImported: awardMap.size,
      memberAwardsImported,
      rolesImported,
      skipped,
      flaggedForReview: flagged.length,
    },
    flaggedItems: flagged,
    previewMembers: [],
  };

  await logAudit({
    userId,
    action: 'IMPORT',
    entityType: 'ExcelImport',
    newValues: summary.counts,
  });

  return summary;
}
