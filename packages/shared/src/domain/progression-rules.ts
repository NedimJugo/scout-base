export interface ProgressionLevelRef {
  id: string;
  name: string;
  order: number;
  category?: string | null;
}

export interface ExistingProgressionRecord {
  levelId: string;
  levelName: string;
  order: number;
  achievedDate: string; // YYYY-MM-DD
}

export interface ProgressionValidationResult {
  valid: boolean;
  canOverride: boolean;
  error?: string;
  warning?: string;
}

/**
 * Validates LZV (Letovi, Zvijezde, Vitez) progression rules:
 * 1. Cannot award the same level twice (hard error, cannot override).
 * 2. Sequential order within track:
 *    - Letovi track: order 1 (Prvi let) -> 2 (Drugi let) -> 3 (Treći let)
 *    - Zvijezde track: order 4 (Prva zvijezda) -> 5 (Druga zvijezda) -> 6 (Treća zvijezda) -> 7 (Izviđač vitez)
 *    - Cannot jump a step within a track without previous step (overridable by admin with explicit confirmation).
 *    - Date of higher level must be after lower level (overridable by admin with explicit confirmation).
 */
export function validateProgressionAssignment(params: {
  targetLevel: ProgressionLevelRef;
  achievedDate: string;
  existingRecords: ExistingProgressionRecord[];
  allLevels: ProgressionLevelRef[];
  overrideException?: boolean;
}): ProgressionValidationResult {
  const { targetLevel, achievedDate, existingRecords, allLevels, overrideException } = params;

  // Hard rule: duplicate level
  if (existingRecords.some((r) => r.levelId === targetLevel.id)) {
    return {
      valid: false,
      canOverride: false,
      error: `Član već posjeduje nivo "${targetLevel.name}". Isti nivo se ne može dodijeliti dvaput.`,
    };
  }

  // Determine prerequisite level within same track (or immediately preceding order if order > 1 and not track start 4)
  // Track 1: 1 -> 2 -> 3 (Letovi)
  // Track 2: 4 -> 5 -> 6 -> 7 (Zvijezde & Vitez)
  const isTrackStart = targetLevel.order === 1 || targetLevel.order === 4;
  const prerequisiteOrder = isTrackStart ? null : targetLevel.order - 1;
  const prerequisiteLevel =
    prerequisiteOrder !== null ? allLevels.find((l) => l.order === prerequisiteOrder) : undefined;

  if (prerequisiteLevel) {
    const existingPrereq = existingRecords.find((r) => r.levelId === prerequisiteLevel.id);
    if (!existingPrereq) {
      const msg = `Nije moguće dodijeliti "${targetLevel.name}" bez prethodnog nivoa "${prerequisiteLevel.name}".`;
      if (!overrideException) {
        return {
          valid: false,
          canOverride: true,
          error: msg,
        };
      }
      return {
        valid: true,
        canOverride: true,
        warning: `Izuzetak potvrđen: ${msg}`,
      };
    }

    // Check chronological order: higher level date must be after lower level date
    if (achievedDate <= existingPrereq.achievedDate) {
      const msg = `Datum nivoa "${targetLevel.name}" (${achievedDate}) mora biti poslije datuma prethodnog nivoa "${prerequisiteLevel.name}" (${existingPrereq.achievedDate}).`;
      if (!overrideException) {
        return {
          valid: false,
          canOverride: true,
          error: msg,
        };
      }
      return {
        valid: true,
        canOverride: true,
        warning: `Izuzetak potvrđen: ${msg}`,
      };
    }
  }

  // Also check if a higher level already exists with an earlier date
  const higherExisting = existingRecords.find(
    (r) => r.order > targetLevel.order && r.achievedDate <= achievedDate
  );
  if (higherExisting) {
    const msg = `Datum nivoa "${targetLevel.name}" (${achievedDate}) mora biti prije već dodijeljenog višeg nivoa "${higherExisting.levelName}" (${higherExisting.achievedDate}).`;
    if (!overrideException) {
      return {
        valid: false,
        canOverride: true,
        error: msg,
      };
    }
    return {
      valid: true,
      canOverride: true,
      warning: `Izuzetak potvrđen: ${msg}`,
    };
  }

  return { valid: true, canOverride: false };
}
