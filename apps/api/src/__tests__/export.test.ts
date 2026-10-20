import { describe, expect, it } from 'vitest';
import {
  exportReportToCsv,
  exportReportToPdf,
  exportReportToXlsx,
} from '../services/export.service.js';

describe('Export Service (XLSX, CSV, PDF with Bosnian diacritics)', () => {
  const sampleReport = {
    title: 'Spisak članova — Izviđači',
    entity: 'members' as const,
    columns: [
      { key: 'fullName', label: 'Ime i prezime', type: 'string' },
      { key: 'unitName', label: 'Vod', type: 'string' },
      { key: 'joinDate', label: 'Datum učlanjenja', type: 'date' },
    ],
    rows: [
      { fullName: 'Ajla Šehić', unitName: 'Vidre', joinDate: '2022-03-03' },
      { fullName: 'Đorđe Žigić', unitName: 'Vidre', joinDate: null },
    ],
    totalRows: 2,
    grouped: false,
    chartData: [],
    generatedAt: '2026-11-30T10:00:00.000Z',
  };

  it('exports valid CSV, XLSX, and PDF buffers', async () => {
    const csv = exportReportToCsv(sampleReport);
    expect(csv).toContain('Ajla Šehić');
    expect(csv).toContain('03.03.2022.');

    const xlsx = await exportReportToXlsx(sampleReport);
    expect(xlsx.length).toBeGreaterThan(1000);

    const pdf = await exportReportToPdf(sampleReport);
    expect(pdf.subarray(0, 4).toString()).toBe('%PDF');
  });
});
