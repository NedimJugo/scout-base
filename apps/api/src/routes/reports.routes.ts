import type { Prisma } from '@prisma/client';
import type { FastifyInstance } from 'fastify';
import {
  REPORT_ENTITY_LABELS,
  REPORT_FIELD_WHITELIST,
  saveReportTemplateSchema,
} from '@scout-base/shared';
import { logAudit } from '../lib/audit.js';
import { authenticate } from '../lib/auth.js';
import { AppError } from '../lib/errors.js';
import { prisma } from '../lib/prisma.js';
import {
  exportReportToCsv,
  exportReportToPdf,
  exportReportToXlsx,
} from '../services/export.service.js';
import {
  getPredefinedReports,
  runDynamicReport,
} from '../services/report-engine.service.js';

export async function reportRoutes(app: FastifyInstance): Promise<void> {
  app.addHook('preHandler', authenticate);

  app.get('/meta', async (_request, reply) => {
    const savedTemplates = await prisma.reportTemplate.findMany({
      orderBy: { updatedAt: 'desc' },
      include: { createdBy: { select: { firstName: true, lastName: true } } },
    });

    return reply.send({
      entities: REPORT_ENTITY_LABELS,
      fields: REPORT_FIELD_WHITELIST,
      predefined: getPredefinedReports(),
      templates: savedTemplates,
    });
  });

  app.post('/run', async (request, reply) => {
    const result = await runDynamicReport(request.body, request.user);
    return reply.send(result);
  });

  app.post('/export/:format', async (request, reply) => {
    const { format } = request.params as { format: string };
    const result = await runDynamicReport(request.body, request.user);
    const safeName = (result.title || 'izvjestaj')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 60);

    if (format === 'xlsx') {
      const buf = await exportReportToXlsx(result);
      return reply
        .header('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
        .header('Content-Disposition', `attachment; filename="${safeName || 'izvjestaj'}.xlsx"`)
        .send(buf);
    }
    if (format === 'csv') {
      const csv = exportReportToCsv(result);
      return reply
        .header('Content-Type', 'text/csv; charset=utf-8')
        .header('Content-Disposition', `attachment; filename="${safeName || 'izvjestaj'}.csv"`)
        .send(csv);
    }
    if (format === 'pdf') {
      const pdf = await exportReportToPdf(result);
      return reply
        .header('Content-Type', 'application/pdf')
        .header('Content-Disposition', `attachment; filename="${safeName || 'izvjestaj'}.pdf"`)
        .send(pdf);
    }

    throw new AppError(400, 'Nepodržan format eksporta. Koristite xlsx, pdf ili csv.', 'INVALID_FORMAT');
  });

  app.post('/templates', async (request, reply) => {
    const input = saveReportTemplateSchema.parse(request.body);
    const template = await prisma.reportTemplate.create({
      data: {
        name: input.name,
        description: input.description || null,
        definition: input.definition as unknown as Prisma.InputJsonValue,
        createdById: request.user.id,
      },
    });

    await logAudit({
      userId: request.user.id,
      action: 'CREATE',
      entityType: 'ReportTemplate',
      entityId: template.id,
      newValues: { name: template.name },
    });

    return reply.status(201).send({ template });
  });

  app.delete('/templates/:id', async (request, reply) => {
    const { id } = request.params as { id: string };
    await prisma.reportTemplate.delete({ where: { id } });
    return reply.send({ ok: true });
  });
}
