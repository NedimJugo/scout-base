import ExcelJS from 'exceljs';
import PdfPrinter from 'pdfmake';
import type { TDocumentDefinitions, TableCell } from 'pdfmake/interfaces';
import { formatDateBs } from '@scout-base/shared';
import { env } from '../config/env.js';
import type { ReportExecutionResult } from './report-engine.service.js';

function formatCellValue(value: string | number | boolean | null, type: string): string {
  if (value === null || value === undefined || value === '') return '—';
  if (typeof value === 'boolean') return value ? 'Da' : 'Ne';
  if (type === 'date' && typeof value === 'string') return formatDateBs(value);
  return String(value);
}

export async function exportReportToXlsx(report: ReportExecutionResult): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = env.TROOP_NAME;
  wb.created = new Date();

  const ws = wb.addWorksheet('Izvještaj');

  // Memorandum title block
  ws.addRow([env.TROOP_NAME]);
  ws.getRow(1).font = { bold: true, size: 14, color: { argb: 'FF1F3D2B' } };
  ws.addRow([`${report.title} — Generisano: ${formatDateBs(report.generatedAt)}`]);
  ws.getRow(2).font = { italic: true, size: 10, color: { argb: 'FF5A5A52' } };
  ws.addRow([]);

  // Header row
  const headerRow = ws.addRow(report.columns.map((c) => c.label));
  headerRow.eachCell((cell) => {
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1F3D2B' } };
    cell.font = { bold: true, color: { argb: 'FFF4EFE4' } };
    cell.alignment = { vertical: 'middle', horizontal: 'left' };
  });

  // Data rows
  report.rows.forEach((row, idx) => {
    const added = ws.addRow(
      report.columns.map((c) => formatCellValue(row[c.key] ?? null, c.type))
    );
    if (idx % 2 === 1) {
      added.eachCell((cell) => {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF7F3EA' } };
      });
    }
  });

  // Auto-size columns
  report.columns.forEach((c, idx) => {
    const col = ws.getColumn(idx + 1);
    const maxLen = Math.max(
      c.label.length,
      ...report.rows.slice(0, 100).map((r) => formatCellValue(r[c.key] ?? null, c.type).length)
    );
    col.width = Math.min(Math.max(maxLen + 4, 14), 45);
  });

  const arrayBuffer = await wb.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}

export function exportReportToCsv(report: ReportExecutionResult): string {
  const escapeCsv = (s: string) => {
    if (s.includes(',') || s.includes('"') || s.includes('\n')) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  };

  const lines = [
    report.columns.map((c) => escapeCsv(c.label)).join(','),
    ...report.rows.map((r) =>
      report.columns.map((c) => escapeCsv(formatCellValue(r[c.key] ?? null, c.type))).join(',')
    ),
  ];

  // UTF-8 BOM for proper Bosnian diacritics in Excel
  return `\uFEFF${lines.join('\r\n')}`;
}

async function getPdfMakeFonts() {
  const vfsFontsModule = await import('pdfmake/build/vfs_fonts.js');
  const vfs =
    (vfsFontsModule as unknown as { pdfMake?: { vfs?: Record<string, string> }; default?: Record<string, string> })
      .pdfMake?.vfs ??
    (vfsFontsModule as unknown as { default?: Record<string, string> }).default ??
    (vfsFontsModule as unknown as Record<string, string>);

  const toBuf = (name: string) => Buffer.from(vfs[name], 'base64');
  return {
    Roboto: {
      normal: toBuf('Roboto-Regular.ttf'),
      bold: toBuf('Roboto-Medium.ttf'),
      italics: toBuf('Roboto-Italic.ttf'),
      bolditalics: toBuf('Roboto-MediumItalic.ttf'),
    },
  };
}

export async function exportReportToPdf(report: ReportExecutionResult): Promise<Buffer> {
  const fonts = await getPdfMakeFonts();
  const printer = new PdfPrinter(fonts);

  const tableBody: TableCell[][] = [
    report.columns.map(
      (c): TableCell => ({
        text: c.label,
        bold: true,
        color: '#F4EFE4',
        fillColor: '#1F3D2B',
        margin: [4, 5, 4, 5],
        fontSize: 9,
      })
    ),
    ...report.rows.map((row, rIdx) =>
      report.columns.map(
        (c): TableCell => ({
          text: formatCellValue(row[c.key] ?? null, c.type),
          fontSize: 8.5,
          color: '#1E1E1A',
          fillColor: rIdx % 2 === 1 ? '#F7F3EA' : '#FFFFFF',
          margin: [4, 4, 4, 4],
        })
      )
    ),
  ];

  const docDefinition: TDocumentDefinitions = {
    pageSize: 'A4',
    pageOrientation: report.columns.length > 6 ? 'landscape' : 'portrait',
    pageMargins: [32, 36, 32, 48],
    content: [
      {
        columns: [
          {
            svg: `<svg width="42" height="42" viewBox="0 0 48 48" xmlns="http://www.w3.org/2000/svg">
              <circle cx="24" cy="24" r="22" fill="#1F3D2B" stroke="#C2562B" stroke-width="2.5"/>
              <path d="M24 8 L30 22 L24 19 L18 22 Z" fill="#F4EFE4"/>
              <path d="M24 40 L28 26 L24 29 L20 26 Z" fill="#C2562B"/>
              <circle cx="24" cy="24" r="3" fill="#F4EFE4"/>
            </svg>`,
            width: 48,
          },
          {
            stack: [
              { text: env.TROOP_NAME.toUpperCase(), bold: true, fontSize: 13, color: '#1F3D2B' },
              { text: `${env.TROOP_ADDRESS} · ${env.TROOP_CITY}`, fontSize: 8.5, color: '#5A5A52', margin: [0, 2, 0, 0] },
              { text: 'SLUŽBENI MEMORANDUM — EVIDENCIJA ODREDA', fontSize: 7.5, color: '#6B7F4E', bold: true, margin: [0, 2, 0, 0] },
            ],
            width: '*',
          },
          {
            stack: [
              { text: `Datum: ${formatDateBs(report.generatedAt)}`, alignment: 'right', fontSize: 9, color: '#1E1E1A' },
              { text: `Ukupno redova: ${report.totalRows}`, alignment: 'right', fontSize: 8.5, color: '#5A5A52', margin: [0, 2, 0, 0] },
            ],
            width: 130,
          },
        ],
        margin: [0, 0, 0, 10],
      },
      {
        canvas: [{ type: 'line', x1: 0, y1: 0, x2: report.columns.length > 6 ? 775 : 530, y2: 0, lineWidth: 1.5, lineColor: '#1F3D2B' }],
        margin: [0, 0, 0, 12],
      },
      { text: report.title, bold: true, fontSize: 14, color: '#1E1E1A', margin: [0, 0, 0, 10] },
      {
        table: {
          headerRows: 1,
          widths: report.columns.map(() => '*'),
          body: tableBody,
        },
        layout: {
          hLineColor: () => '#DDD5C3',
          vLineColor: () => '#DDD5C3',
          hLineWidth: () => 0.5,
          vLineWidth: () => 0.5,
        },
      },
      {
        columns: [
          {
            stack: [
              { text: '____________________________', color: '#5A5A52' },
              { text: 'Načelnik/ca odreda', fontSize: 8.5, color: '#5A5A52', margin: [0, 3, 0, 0] },
            ],
            margin: [0, 32, 0, 0],
          },
          {
            stack: [
              { text: 'M.P.', alignment: 'center', fontSize: 9, color: '#8C8577' },
            ],
            margin: [0, 36, 0, 0],
          },
          {
            stack: [
              { text: '____________________________', alignment: 'right', color: '#5A5A52' },
              { text: 'Starješina odreda', alignment: 'right', fontSize: 8.5, color: '#5A5A52', margin: [0, 3, 0, 0] },
            ],
            margin: [0, 32, 0, 0],
          },
        ],
      },
    ],
    footer: (currentPage, pageCount) => ({
      text: `Scout Base · ${env.TROOP_NAME} · Stranica ${currentPage} od ${pageCount}`,
      alignment: 'center',
      fontSize: 8,
      color: '#7A7467',
      margin: [0, 12, 0, 0],
    }),
    defaultStyle: {
      font: 'Roboto',
    },
  };

  return new Promise<Buffer>((resolve, reject) => {
    const doc = printer.createPdfKitDocument(docDefinition);
    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
    doc.end();
  });
}
