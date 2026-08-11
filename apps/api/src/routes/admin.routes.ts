import bcrypt from 'bcryptjs';
import type { FastifyInstance } from 'fastify';
import { createUserSchema, updateUserSchema } from '@scout-base/shared';
import { logAudit } from '../lib/audit.js';
import { requireRoles } from '../lib/auth.js';
import { AppError } from '../lib/errors.js';
import { prisma } from '../lib/prisma.js';

export async function adminRoutes(app: FastifyInstance): Promise<void> {
  // Users management (ADMIN only)
  app.get('/users', { preHandler: [requireRoles('ADMIN')] }, async (_request, reply) => {
    const users = await prisma.user.findMany({
      include: { unit: { select: { id: true, name: true, color: true } } },
      orderBy: { createdAt: 'asc' },
    });
    return reply.send({
      items: users.map((u) => ({
        id: u.id,
        email: u.email,
        firstName: u.firstName,
        lastName: u.lastName,
        role: u.role,
        unitId: u.unitId,
        unit: u.unit,
        active: u.active,
        createdAt: u.createdAt.toISOString(),
      })),
    });
  });

  app.post('/users', { preHandler: [requireRoles('ADMIN')] }, async (request, reply) => {
    const input = createUserSchema.parse(request.body);
    if (input.role === 'UNIT_LEADER' && !input.unitId) {
      throw new AppError(400, 'Za ulogu Vođa voda morate odabrati vod.', 'VALIDATION_ERROR', {
        unitId: ['Odaberite vod za vođu voda'],
      });
    }
    const passwordHash = await bcrypt.hash(input.password, 10);
    const created = await prisma.user.create({
      data: {
        email: input.email,
        passwordHash,
        firstName: input.firstName,
        lastName: input.lastName,
        role: input.role,
        unitId: input.unitId ?? null,
        active: input.active,
      },
    });
    await logAudit({
      userId: request.user.id,
      action: 'CREATE',
      entityType: 'User',
      entityId: created.id,
      newValues: { email: created.email, role: created.role },
    });
    return reply.status(201).send({
      user: {
        id: created.id,
        email: created.email,
        firstName: created.firstName,
        lastName: created.lastName,
        role: created.role,
        unitId: created.unitId,
        active: created.active,
      },
    });
  });

  app.put('/users/:id', { preHandler: [requireRoles('ADMIN')] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const input = updateUserSchema.parse(request.body);
    const data: Record<string, unknown> = {
      ...(input.email ? { email: input.email } : {}),
      ...(input.firstName ? { firstName: input.firstName } : {}),
      ...(input.lastName ? { lastName: input.lastName } : {}),
      ...(input.role ? { role: input.role } : {}),
      ...(input.unitId !== undefined ? { unitId: input.unitId } : {}),
      ...(input.active !== undefined ? { active: input.active } : {}),
    };
    if (input.password) {
      data.passwordHash = await bcrypt.hash(input.password, 10);
    }
    const updated = await prisma.user.update({ where: { id }, data });
    await logAudit({
      userId: request.user.id,
      action: 'UPDATE',
      entityType: 'User',
      entityId: id,
      newValues: { email: updated.email, role: updated.role, active: updated.active },
    });
    return reply.send({ ok: true });
  });

  // Audit logs viewer (ADMIN & TROOP_LEADER)
  app.get('/audit-logs', { preHandler: [requireRoles('ADMIN', 'TROOP_LEADER')] }, async (request, reply) => {
    const query = request.query as { entityType?: string; limit?: string };
    const limit = Math.min(200, Math.max(10, Number(query.limit ?? 80)));

    const items = await prisma.auditLog.findMany({
      where: query.entityType ? { entityType: query.entityType } : undefined,
      include: { user: { select: { firstName: true, lastName: true, email: true } } },
      orderBy: { createdAt: 'desc' },
      take: limit,
    });

    return reply.send({ items });
  });
}
