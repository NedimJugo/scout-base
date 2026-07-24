import { describe, expect, it } from 'vitest';
import {
  calculateAge,
  formatAgeBs,
  getCategoryForAge,
  getDefaultUnitNameForDob,
  getUpcomingBirthday,
  getUpcomingCategoryTransition,
  isMinor,
} from '../domain/age-rules.js';

describe('age-rules', () => {
  const ref = new Date('2026-11-30T00:00:00Z');

  it('calculates exact age and formats as "X godina, Y mjeseci"', () => {
    const age = calculateAge('2003-10-09', ref);
    expect(age).toEqual({ years: 23, months: 1, days: 21 });
    expect(formatAgeBs('2003-10-09', ref)).toBe('23 godina, 1 mjeseci');
  });

  it('assigns correct categories by age boundaries', () => {
    expect(getCategoryForAge(6).label).toBe('Cicibani');
    expect(getCategoryForAge(7).label).toBe('Poletarci i pčelice');
    expect(getCategoryForAge(11).label).toBe('Poletarci i pčelice');
    expect(getCategoryForAge(12).label).toBe('Mlađi izviđači');
    expect(getCategoryForAge(14).label).toBe('Mlađi izviđači');
    expect(getCategoryForAge(15).label).toBe('Izviđači');
    expect(getCategoryForAge(18).label).toBe('Izviđači');
    expect(getCategoryForAge(19).label).toBe('Brđani');
  });

  it('assigns correct default units by DOB', () => {
    expect(getDefaultUnitNameForDob('2021-05-01', ref)).toBe('Zvjezdice');
    expect(getDefaultUnitNameForDob('2017-02-06', ref)).toBe('Orlovi');
    expect(getDefaultUnitNameForDob('2013-03-29', ref)).toBe('Lastavice');
    expect(getDefaultUnitNameForDob('2010-01-01', ref)).toBe('Vidre');
    expect(getDefaultUnitNameForDob('2003-10-09', ref)).toBeNull();
  });

  it('detects minors, upcoming birthdays, and upcoming category transitions', () => {
    expect(isMinor('2010-01-01', ref)).toBe(true);
    expect(isMinor('2003-10-09', ref)).toBe(false);

    const bday = getUpcomingBirthday('2010-12-03', 7, ref);
    expect(bday).toEqual({ daysUntil: 3, turningAge: 16, birthdayDate: '2026-12-03' });

    const transition = getUpcomingCategoryTransition('2011-12-20', 60, ref);
    expect(transition?.currentCategory.code).toBe('MLADJI_IZVIDJACI');
    expect(transition?.nextCategory.code).toBe('IZVIDJACI');
    expect(transition?.turningAge).toBe(15);
  });
});
