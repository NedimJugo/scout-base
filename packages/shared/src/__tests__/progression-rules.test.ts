import { describe, expect, it } from 'vitest';
import { validateProgressionAssignment } from '../domain/progression-rules.js';

describe('progression-rules (LZV)', () => {
  const levels = [
    { id: 'l1', name: 'Prvi let', order: 1 },
    { id: 'l2', name: 'Drugi let', order: 2 },
    { id: 'l3', name: 'Treći let', order: 3 },
    { id: 'z1', name: 'Prva zvijezda', order: 4 },
    { id: 'z2', name: 'Druga zvijezda', order: 5 },
    { id: 'z3', name: 'Treća zvijezda', order: 6 },
    { id: 'v', name: 'Izviđač vitez', order: 7 },
  ];

  it('blocks Druga zvijezda without Prva zvijezda unless overridden', () => {
    const blocked = validateProgressionAssignment({
      targetLevel: levels[4],
      achievedDate: '2024-11-25',
      existingRecords: [],
      allLevels: levels,
    });
    expect(blocked.valid).toBe(false);
    expect(blocked.canOverride).toBe(true);

    const overridden = validateProgressionAssignment({
      targetLevel: levels[4],
      achievedDate: '2024-11-25',
      existingRecords: [],
      allLevels: levels,
      overrideException: true,
    });
    expect(overridden.valid).toBe(true);
    expect(overridden.warning).toBeTruthy();
  });

  it('blocks duplicate level even with override', () => {
    const dup = validateProgressionAssignment({
      targetLevel: levels[3],
      achievedDate: '2024-11-25',
      existingRecords: [
        { levelId: 'z1', levelName: 'Prva zvijezda', order: 4, achievedDate: '2023-11-25' },
      ],
      allLevels: levels,
      overrideException: true,
    });
    expect(dup.valid).toBe(false);
    expect(dup.canOverride).toBe(false);
  });

  it('requires higher level date to be after lower level date', () => {
    const invalidDate = validateProgressionAssignment({
      targetLevel: levels[4],
      achievedDate: '2023-10-01',
      existingRecords: [
        { levelId: 'z1', levelName: 'Prva zvijezda', order: 4, achievedDate: '2023-11-25' },
      ],
      allLevels: levels,
    });
    expect(invalidDate.valid).toBe(false);
    expect(invalidDate.canOverride).toBe(true);
  });
});
