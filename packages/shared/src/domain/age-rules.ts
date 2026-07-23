export type ScoutCategoryCode =
  | 'CICIBANI'
  | 'POLETARCI'
  | 'MLADJI_IZVIDJACI'
  | 'IZVIDJACI'
  | 'BRDJANI'
  | 'NEPOZNATO';

export interface ScoutCategoryInfo {
  code: ScoutCategoryCode;
  label: string;
  minAge: number | null;
  maxAge: number | null;
  defaultUnitName: string | null;
}

export const SCOUT_CATEGORIES: Record<ScoutCategoryCode, ScoutCategoryInfo> = {
  CICIBANI: {
    code: 'CICIBANI',
    label: 'Cicibani',
    minAge: 0,
    maxAge: 6,
    defaultUnitName: 'Zvjezdice',
  },
  POLETARCI: {
    code: 'POLETARCI',
    label: 'Poletarci i pčelice',
    minAge: 7,
    maxAge: 11,
    defaultUnitName: 'Orlovi',
  },
  MLADJI_IZVIDJACI: {
    code: 'MLADJI_IZVIDJACI',
    label: 'Mlađi izviđači',
    minAge: 12,
    maxAge: 14,
    defaultUnitName: 'Lastavice',
  },
  IZVIDJACI: {
    code: 'IZVIDJACI',
    label: 'Izviđači',
    minAge: 15,
    maxAge: 18,
    defaultUnitName: 'Vidre',
  },
  BRDJANI: {
    code: 'BRDJANI',
    label: 'Brđani',
    minAge: 19,
    maxAge: null,
    defaultUnitName: null,
  },
  NEPOZNATO: {
    code: 'NEPOZNATO',
    label: 'Nepoznato',
    minAge: null,
    maxAge: null,
    defaultUnitName: null,
  },
};

export interface AgeBreakdown {
  years: number;
  months: number;
  days: number;
}

function parseDateOnly(input: Date | string): Date | null {
  if (input instanceof Date) {
    if (Number.isNaN(input.getTime())) return null;
    return new Date(Date.UTC(input.getUTCFullYear(), input.getUTCMonth(), input.getUTCDate()));
  }
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(input.trim());
  if (match) {
    const year = Number(match[1]);
    const month = Number(match[2]) - 1;
    const day = Number(match[3]);
    return new Date(Date.UTC(year, month, day));
  }
  const parsed = new Date(input);
  if (Number.isNaN(parsed.getTime())) return null;
  return new Date(Date.UTC(parsed.getUTCFullYear(), parsed.getUTCMonth(), parsed.getUTCDate()));
}

/**
 * Calculates exact age in years, months, days as of reference date (defaults to today).
 */
export function calculateAge(
  dob: Date | string | null | undefined,
  refDate: Date = new Date()
): AgeBreakdown | null {
  if (!dob) return null;
  const birth = parseDateOnly(dob);
  if (!birth) return null;

  const ref = new Date(Date.UTC(refDate.getUTCFullYear(), refDate.getUTCMonth(), refDate.getUTCDate()));
  if (birth > ref) return null;

  let years = ref.getUTCFullYear() - birth.getUTCFullYear();
  let months = ref.getUTCMonth() - birth.getUTCMonth();
  let days = ref.getUTCDate() - birth.getUTCDate();

  if (days < 0) {
    months -= 1;
    const prevMonthLastDay = new Date(Date.UTC(ref.getUTCFullYear(), ref.getUTCMonth(), 0)).getUTCDate();
    days += prevMonthLastDay;
  }

  if (months < 0) {
    years -= 1;
    months += 12;
  }

  return { years, months, days };
}

/**
 * Formats age as "X godina, Y mjeseci".
 */
export function formatAgeBs(
  dob: Date | string | null | undefined,
  refDate: Date = new Date()
): string {
  const age = calculateAge(dob, refDate);
  if (!age) return 'Nepoznato';
  return `${age.years} godina, ${age.months} mjeseci`;
}

/**
 * Determines scout category by age in years:
 * <7 Cicibani · 7–11 Poletarci i pčelice · 12–14 Mlađi izviđači · 15–18 Izviđači · 19+ Brđani
 */
export function getCategoryForAge(years: number | null | undefined): ScoutCategoryInfo {
  if (years === null || years === undefined || Number.isNaN(years)) {
    return SCOUT_CATEGORIES.NEPOZNATO;
  }
  if (years < 7) return SCOUT_CATEGORIES.CICIBANI;
  if (years <= 11) return SCOUT_CATEGORIES.POLETARCI;
  if (years <= 14) return SCOUT_CATEGORIES.MLADJI_IZVIDJACI;
  if (years <= 18) return SCOUT_CATEGORIES.IZVIDJACI;
  return SCOUT_CATEGORIES.BRDJANI;
}

export function getCategoryForDob(
  dob: Date | string | null | undefined,
  refDate: Date = new Date()
): ScoutCategoryInfo {
  const age = calculateAge(dob, refDate);
  return getCategoryForAge(age?.years ?? null);
}

/**
 * Default unit name recommended for a member's age (admin can override).
 */
export function getDefaultUnitNameForDob(
  dob: Date | string | null | undefined,
  refDate: Date = new Date()
): string | null {
  return getCategoryForDob(dob, refDate).defaultUnitName;
}

/**
 * Returns true if member is under 18 years old.
 */
export function isMinor(
  dob: Date | string | null | undefined,
  refDate: Date = new Date()
): boolean {
  const age = calculateAge(dob, refDate);
  if (!age) return false;
  return age.years < 18;
}

export interface UpcomingTransition {
  currentCategory: ScoutCategoryInfo;
  nextCategory: ScoutCategoryInfo;
  transitionDate: string;
  daysUntil: number;
  turningAge: number;
}

const TRANSITION_AGES = [7, 12, 15, 19] as const;

/**
 * Checks if a member will transition to the next age category/unit within `withinDays` (default 90 days).
 */
export function getUpcomingCategoryTransition(
  dob: Date | string | null | undefined,
  withinDays = 90,
  refDate: Date = new Date()
): UpcomingTransition | null {
  if (!dob) return null;
  const birth = parseDateOnly(dob);
  if (!birth) return null;

  const age = calculateAge(birth, refDate);
  if (!age) return null;

  const ref = new Date(Date.UTC(refDate.getUTCFullYear(), refDate.getUTCMonth(), refDate.getUTCDate()));

  for (const targetAge of TRANSITION_AGES) {
    if (age.years === targetAge - 1) {
      const transitionDate = new Date(
        Date.UTC(birth.getUTCFullYear() + targetAge, birth.getUTCMonth(), birth.getUTCDate())
      );
      const diffMs = transitionDate.getTime() - ref.getTime();
      const daysUntil = Math.ceil(diffMs / (1000 * 60 * 60 * 24));
      if (daysUntil >= 0 && daysUntil <= withinDays) {
        return {
          currentCategory: getCategoryForAge(age.years),
          nextCategory: getCategoryForAge(targetAge),
          transitionDate: transitionDate.toISOString().slice(0, 10),
          daysUntil,
          turningAge: targetAge,
        };
      }
    }
  }
  return null;
}

export interface UpcomingBirthday {
  daysUntil: number;
  turningAge: number;
  birthdayDate: string;
}

/**
 * Checks if a member has a birthday within the next `windowDays` (default 7 days, i.e., this week).
 */
export function getUpcomingBirthday(
  dob: Date | string | null | undefined,
  windowDays = 7,
  refDate: Date = new Date()
): UpcomingBirthday | null {
  if (!dob) return null;
  const birth = parseDateOnly(dob);
  if (!birth) return null;

  const ref = new Date(Date.UTC(refDate.getUTCFullYear(), refDate.getUTCMonth(), refDate.getUTCDate()));
  let candidateYear = ref.getUTCFullYear();
  let candidate = new Date(Date.UTC(candidateYear, birth.getUTCMonth(), birth.getUTCDate()));

  if (candidate < ref) {
    candidateYear += 1;
    candidate = new Date(Date.UTC(candidateYear, birth.getUTCMonth(), birth.getUTCDate()));
  }

  const daysUntil = Math.round((candidate.getTime() - ref.getTime()) / (1000 * 60 * 60 * 24));
  if (daysUntil >= 0 && daysUntil <= windowDays) {
    return {
      daysUntil,
      turningAge: candidateYear - birth.getUTCFullYear(),
      birthdayDate: candidate.toISOString().slice(0, 10),
    };
  }
  return null;
}
