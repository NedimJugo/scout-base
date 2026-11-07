import { describe, expect, it } from 'vitest';
import {
  buildSampleWorkbook,
  SAMPLE_MALFORMED_PHONE,
  SAMPLE_NEAR_MISS,
} from '../dev/sample-workbook.js';
import {
  parseScoutBaseWorkbook,
  parseTimedListString,
  previewExcelImport,
} from '../services/excel-import.service.js';

describe('Excel Import Parser (synthetic Scout_Base.xlsx)', () => {
  it('parses multi-item timed strings accurately', () => {
    expect(parseTimedListString('Plivač (2024-08-06), Izletnik (2024-08-07)')).toEqual([
      { name: 'Plivač', date: '2024-08-06' },
      { name: 'Izletnik', date: '2024-08-07' },
    ]);
    expect(
      parseTimedListString('Prva zvijezda  (2023-11-25), Druga zvijezda  (2024-11-25)')
    ).toEqual([
      { name: 'Prva zvijezda', date: '2023-11-25' },
      { name: 'Druga zvijezda', date: '2024-11-25' },
    ]);
  });

  it('parses and previews all 11 sheets of Scout_Base.xlsx without guessing ambiguous names', async () => {
    const buffer = await buildSampleWorkbook();
    const parsed = await parseScoutBaseWorkbook(buffer);

    expect(parsed.members.length).toBe(140);
    expect(parsed.activities.length).toBe(2);
    expect(parsed.roles.length).toBe(6);
    expect(parsed.skills.length).toBe(7);
    expect(parsed.progressionLevels.length).toBe(7);
    expect(parsed.awards.length).toBe(6);

    const summary = await previewExcelImport(buffer);
    expect(summary.counts.membersImported).toBe(140);
    expect(summary.counts.participationsImported).toBe(10);
    expect(summary.counts.memberSkillsImported).toBe(3);

    // A similar name (e.g. "Amra" vs "Amna") must be flagged, not guessed
    const nearMissFlag = summary.flaggedItems.find((i) => i.subject === SAMPLE_NEAR_MISS.written);
    expect(nearMissFlag).toBeDefined();
    expect(nearMissFlag?.reason).toContain(SAMPLE_NEAR_MISS.existing);

    // An invalid phone number must be flagged
    const phoneFlag = summary.flaggedItems.find(
      (i) => i.subject === SAMPLE_MALFORMED_PHONE.name && i.reason.includes(SAMPLE_MALFORMED_PHONE.phone)
    );
    expect(phoneFlag).toBeDefined();
  });
});
