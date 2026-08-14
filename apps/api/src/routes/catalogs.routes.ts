import type { FastifyInstance } from 'fastify';
import {
  activityTypeCatalogSchema,
  awardCatalogSchema,
  progressionLevelCatalogSchema,
  roleCatalogSchema,
  skillCatalogSchema,
  unitCatalogSchema,
} from '@scout-base/shared';
import { logAudit } from '../lib/audit.js';
import { authenticate, requireRoles } from '../lib/auth.js';
import { prisma } from '../lib/prisma.js';

export async function catalogRoutes(app: FastifyInstance): Promise<void> {
  app.addHook('preHandler', authenticate);

  // Combined bootstrap endpoint for dropdowns across the entire UI
  app.get('/all', async (_request, reply) => {
    const [units, roles, skills, progressionLevels, awards, activityTypes] = await Promise.all([
      prisma.unit.findMany({
        include: {
          leader: { select: { id: true, firstName: true, lastName: true } },
          _count: { select: { currentMembers: true } },
        },
        orderBy: { minAge: 'asc' },
      }),
      prisma.role.findMany({ orderBy: { name: 'asc' } }),
      prisma.skill.findMany({ orderBy: { name: 'asc' } }),
      prisma.progressionLevel.findMany({ orderBy: { order: 'asc' } }),
      prisma.award.findMany({ orderBy: { name: 'asc' } }),
      prisma.activityType.findMany({ orderBy: { name: 'asc' } }),
    ]);

    return reply.send({ units, roles, skills, progressionLevels, awards, activityTypes });
  });

  const adminOnly = { preHandler: [requireRoles('ADMIN')] };

  // Units
  app.post('/units', adminOnly, async (req, reply) => {
    const data = unitCatalogSchema.parse(req.body);
    const item = await prisma.unit.create({ data: { ...data, leaderId: data.leaderId || null } });
    await logAudit({ userId: req.user.id, action: 'CREATE', entityType: 'Unit', entityId: item.id, newValues: data });
    return reply.status(201).send({ item });
  });
  app.put('/units/:id', adminOnly, async (req, reply) => {
    const { id } = req.params as { id: string };
    const data = unitCatalogSchema.parse(req.body);
    const item = await prisma.unit.update({ where: { id }, data: { ...data, leaderId: data.leaderId || null } });
    await logAudit({ userId: req.user.id, action: 'UPDATE', entityType: 'Unit', entityId: id, newValues: data });
    return reply.send({ item });
  });
  app.delete('/units/:id', adminOnly, async (req, reply) => {
    const { id } = req.params as { id: string };
    await prisma.unit.delete({ where: { id } });
    await logAudit({ userId: req.user.id, action: 'DELETE', entityType: 'Unit', entityId: id });
    return reply.send({ ok: true });
  });

  // Roles
  app.post('/roles', adminOnly, async (req, reply) => {
    const data = roleCatalogSchema.parse(req.body);
    const item = await prisma.role.create({ data: { ...data, description: data.description || null } });
    await logAudit({ userId: req.user.id, action: 'CREATE', entityType: 'Role', entityId: item.id, newValues: data });
    return reply.status(201).send({ item });
  });
  app.put('/roles/:id', adminOnly, async (req, reply) => {
    const { id } = req.params as { id: string };
    const data = roleCatalogSchema.parse(req.body);
    const item = await prisma.role.update({ where: { id }, data: { ...data, description: data.description || null } });
    await logAudit({ userId: req.user.id, action: 'UPDATE', entityType: 'Role', entityId: id, newValues: data });
    return reply.send({ item });
  });
  app.delete('/roles/:id', adminOnly, async (req, reply) => {
    const { id } = req.params as { id: string };
    await prisma.role.delete({ where: { id } });
    return reply.send({ ok: true });
  });

  // Skills
  app.post('/skills', adminOnly, async (req, reply) => {
    const data = skillCatalogSchema.parse(req.body);
    const item = await prisma.skill.create({ data });
    await logAudit({ userId: req.user.id, action: 'CREATE', entityType: 'Skill', entityId: item.id, newValues: data });
    return reply.status(201).send({ item });
  });
  app.put('/skills/:id', adminOnly, async (req, reply) => {
    const { id } = req.params as { id: string };
    const data = skillCatalogSchema.parse(req.body);
    const item = await prisma.skill.update({ where: { id }, data });
    return reply.send({ item });
  });
  app.delete('/skills/:id', adminOnly, async (req, reply) => {
    const { id } = req.params as { id: string };
    await prisma.skill.delete({ where: { id } });
    return reply.send({ ok: true });
  });

  // Progression Levels (LZV)
  app.post('/progression-levels', adminOnly, async (req, reply) => {
    const data = progressionLevelCatalogSchema.parse(req.body);
    const item = await prisma.progressionLevel.create({ data });
    return reply.status(201).send({ item });
  });
  app.put('/progression-levels/:id', adminOnly, async (req, reply) => {
    const { id } = req.params as { id: string };
    const data = progressionLevelCatalogSchema.parse(req.body);
    const item = await prisma.progressionLevel.update({ where: { id }, data });
    return reply.send({ item });
  });
  app.delete('/progression-levels/:id', adminOnly, async (req, reply) => {
    const { id } = req.params as { id: string };
    await prisma.progressionLevel.delete({ where: { id } });
    return reply.send({ ok: true });
  });

  // Awards
  app.post('/awards', adminOnly, async (req, reply) => {
    const data = awardCatalogSchema.parse(req.body);
    const item = await prisma.award.create({ data });
    return reply.status(201).send({ item });
  });
  app.put('/awards/:id', adminOnly, async (req, reply) => {
    const { id } = req.params as { id: string };
    const data = awardCatalogSchema.parse(req.body);
    const item = await prisma.award.update({ where: { id }, data });
    return reply.send({ item });
  });
  app.delete('/awards/:id', adminOnly, async (req, reply) => {
    const { id } = req.params as { id: string };
    await prisma.award.delete({ where: { id } });
    return reply.send({ ok: true });
  });

  // Activity Types
  app.post('/activity-types', adminOnly, async (req, reply) => {
    const data = activityTypeCatalogSchema.parse(req.body);
    const item = await prisma.activityType.create({ data });
    return reply.status(201).send({ item });
  });
  app.put('/activity-types/:id', adminOnly, async (req, reply) => {
    const { id } = req.params as { id: string };
    const data = activityTypeCatalogSchema.parse(req.body);
    const item = await prisma.activityType.update({ where: { id }, data });
    return reply.send({ item });
  });
  app.delete('/activity-types/:id', adminOnly, async (req, reply) => {
    const { id } = req.params as { id: string };
    await prisma.activityType.delete({ where: { id } });
    return reply.send({ ok: true });
  });
}
