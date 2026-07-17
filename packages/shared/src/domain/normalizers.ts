export const PLACEHOLDER_VALUES = new Set(['-', '--', '---', 'n/a', 'fali', 'nema', '']);

/**
 * Normalizes a Bosnian personal name: trims, collapses whitespace, capitalizes each word/hyphen segment.
 */
export function normalizeName(input: string): string {
  const cleaned = input.trim().replace(/\s+/g, ' ');
  if (!cleaned) return '';

  return cleaned
    .split(' ')
    .map((word) =>
      word
        .split('-')
        .map((part) => {
          if (!part) return '';
          const first = part.charAt(0).toLocaleUpperCase('bs-BA');
          const rest = part.slice(1).toLocaleLowerCase('bs-BA');
          return first + rest;
        })
        .join('-')
    )
    .join(' ');
}

/**
 * Validates and normalizes a Bosnia and Herzegovina phone number to E.164 (+387...).
 * Accepts:
 * - Mobile: 060 (7 digits after prefix), 061-067 (6 digits after prefix)
 * - Landline: 030-039, 049, 050-059 (6 digits after prefix)
 * Accepts separators: spaces, dashes, slashes, parentheses, leading 0, +387, 00387.
 */
export function normalizeBihPhone(input: string | null | undefined): string | null {
  if (!input) return null;
  const trimmed = input.trim();
  if (PLACEHOLDER_VALUES.has(trimmed.toLowerCase())) return null;

  const digitsOnly = trimmed.replace(/[\s\-/.()]+/g, '');
  let national = '';

  if (digitsOnly.startsWith('+387')) {
    national = digitsOnly.slice(4);
  } else if (digitsOnly.startsWith('00387')) {
    national = digitsOnly.slice(5);
  } else if (digitsOnly.startsWith('387') && digitsOnly.length >= 11) {
    national = digitsOnly.slice(3);
  } else if (digitsOnly.startsWith('0')) {
    national = digitsOnly.slice(1);
  } else {
    return null;
  }

  // Strip accidental leading zero after country code (+387061...)
  if (national.startsWith('0')) {
    national = national.slice(1);
  }

  if (!/^\d+$/.test(national)) return null;

  // Mobile 060: 2 prefix digits ("60") + 7 subscriber digits = 9 digits (some legacy 060 have 6)
  if (national.startsWith('60') && (national.length === 9 || national.length === 8)) {
    return `+387${national}`;
  }

  // Mobile 061-067: 2 prefix digits + 6 subscriber digits = 8 digits (allow 9 for rare extended ranges)
  if (/^6[1-7]/.test(national) && (national.length === 8 || national.length === 9)) {
    return `+387${national}`;
  }

  // Landline 030-039, 049, 050-059: 2 prefix digits + 6 subscriber digits = 8 digits
  if (/^(3[0-9]|49|5[0-9])/.test(national) && national.length === 8) {
    return `+387${national}`;
  }

  return null;
}

/**
 * Formats an E.164 BiH phone number for display:
 * +38761234567 -> "061 234 567"
 * +387601002000 -> "060 100 2000"
 */
export function formatBihPhoneDisplay(phone: string | null | undefined): string {
  if (!phone) return '—';
  const normalized = phone.startsWith('+387') ? phone : normalizeBihPhone(phone);
  if (!normalized) return phone;

  const national = normalized.slice(4); // without +387
  const prefix = `0${national.slice(0, 2)}`;
  const rest = national.slice(2);

  if (rest.length === 7) {
    return `${prefix} ${rest.slice(0, 3)} ${rest.slice(3)}`;
  }
  if (rest.length === 6) {
    return `${prefix} ${rest.slice(0, 3)} ${rest.slice(3)}`;
  }
  return `0${national}`;
}

/**
 * Formats a date as Bosnian standard dd.mm.yyyy.
 */
export function formatDateBs(date: Date | string | null | undefined): string {
  if (!date) return '—';
  const d = typeof date === 'string' ? new Date(date) : date;
  if (Number.isNaN(d.getTime())) return '—';

  const day = String(d.getUTCDate()).padStart(2, '0');
  const month = String(d.getUTCMonth() + 1).padStart(2, '0');
  const year = d.getUTCFullYear();
  return `${day}.${month}.${year}.`;
}

/**
 * Converts a Date or string into YYYY-MM-DD string (UTC safe for date-only values).
 */
export function toIsoDate(date: Date | string | null | undefined): string | null {
  if (!date) return null;
  if (typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date.trim())) {
    return date.trim();
  }
  const d = typeof date === 'string' ? new Date(date) : date;
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString().slice(0, 10);
}

/**
 * Removes Bosnian diacritics for normalized search comparisons.
 */
export function stripDiacritics(input: string): string {
  return input
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}
