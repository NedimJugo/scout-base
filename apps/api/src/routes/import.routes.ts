import type { FastifyInstance } from 'fastify';
import { requireRoles } from '../lib/auth.js';
import { AppError } from '../lib/errors.js';
import { commitExcelImport, previewExcelImport } from '../services/excel-import.service.js';

export async function importRoutes(app: FastifyInstance): Promise<void> {
  app.addHook('preHandler', requireRoles('ADMIN', 'TROOP_LEADER'));

  app.post('/excel/preview', async (request, reply) => {
    const file = await request.file();
    if (!file) {
      throw new AppError(400, 'Priložite Excel fajl (.xlsx) za pregled importa.', 'MISSING_FILE');
    }
    const buffer = await file.toBuffer();
    const summary = await previewExcelImport(buffer);
    return reply.send(summary);
  });

  app.post('/excel/commit', async (request, reply) => {
    const file = await request.file();
    if (!file) {
      throw new AppError(400, 'Priložite Excel fajl (.xlsx) za import.', 'MISSING_FILE');
    }
    const buffer = await file.toBuffer();
    const summary = await commitExcelImport(buffer, request.user.id);
    return reply.send(summary);
  });
}
