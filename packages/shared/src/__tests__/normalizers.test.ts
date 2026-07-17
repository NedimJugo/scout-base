import { describe, expect, it } from 'vitest';
import {
  formatBihPhoneDisplay,
  formatDateBs,
  normalizeBihPhone,
  normalizeName,
} from '../domain/normalizers.js';

describe('normalizers', () => {
  it('normalizes BiH phone numbers across formats to E.164 and display', () => {
    expect(normalizeBihPhone('061-100-200')).toBe('+38761100200');
    expect(normalizeBihPhone('060/100/2003')).toBe('+387601002003');
    expect(normalizeBihPhone('+387 62 100 300')).toBe('+38762100300');
    expect(normalizeBihPhone('033 100 400')).toBe('+38733100400');
    expect(normalizeBihPhone('--')).toBeNull();
    expect(normalizeBihPhone('123')).toBeNull();

    expect(formatBihPhoneDisplay('+38761100200')).toBe('061 100 200');
    expect(formatBihPhoneDisplay('+387601002003')).toBe('060 100 2003');
  });

  it('normalizes Bosnian names and dates', () => {
    expect(normalizeName('  ajla   šehić ')).toBe('Ajla Šehić');
    expect(normalizeName('damir hodžić - dado')).toBe('Damir Hodžić - Dado');
    expect(formatDateBs('2024-08-30')).toBe('30.08.2024.');
  });
});
