import type { FastifyInstance } from 'fastify';
import {
  addActivityParticipantsSchema,
  createActivitySchema,
  formatBihPhoneDisplay,
  toIsoDate,
  updateActivitySchema,
} from '@scout-base/shared';
import { logAudit } from '../lib/audit.js';
import { authenticate } from '../lib/auth.js';
import { AppError } from '../lib/errors.js';
import { canEditMembers, canViewContacts } from '../lib/privacy.js';
import { prisma } from '../lib/prisma.js';

export async function activityRoutes(app: FastifyInstance): Promise<void> {
  app.addHook('preHandler', authenticate);

  app.get('/', async (request, reply) => {
    const query = request.query as { typeId?: string; year?: string; search?: string };
    const where: Record<string, unknown> = {};

    if (query.typeId) where.activityTypeId = query.typeId;
    if (query.search?.trim()) {
      where.OR = [
        { name: { contains: query.search.trim(), mode: 'insensitive' } },
        { location: { contains: query.search.trim(), mode: 'insensitive' } },
      ];
    }
    if (query.year && /^\d{4}$/.test(query.year)) {
      const y = Number(query.year);
      where.startDate = {
        gte: new Date(Date.UTC(y, 0, 1)),
        lte: new Date(Date.UTC(y, 11, 31)),
      };
    }

    const items = await prisma.activity.findMany({
      where,
      include: {
        activityType: true,
        _count: { select: { participants: true } },
      },
      orderBy: { startDate: 'desc' },
    });

    return reply.send({
      items: items.map((a) => ({
        id: a.id,
        name: a.name,
        activityTypeId: a.activityTypeId,
        activityType: a.activityType,
        startDate: toIsoDate(a.startDate),
        endDate: toIsoDate(a.endDate),
        location: a.location,
        description: a.description,
        organizer: a.organizer,
        participantCount: a._count.participants,
      })),
    });
  });

  app.get('/:id', async (request, reply) => {
    const { id } = request.params as { id: string };
    const activity = await prisma.activity.findUnique({
      where: { id },
      include: {
        activityType: true,
        participants: {
          include: {
            member: {
              include: {
                currentUnit: true,
                guardians: { include: { guardian: true } },
              },
            },
          },
          orderBy: { member: { lastName: 'asc' } },
        },
      },
    });
    if (!activity) throw new AppError(404, 'Aktivnost nije pronađena.', 'NOT_FOUND');

    const showContacts = canViewContacts(request.user);

    return reply.send({
      activity: {
        id: activity.id,
        name: activity.name,
        activityTypeId: activity.activityTypeId,
        activityType: activity.activityType,
        startDate: toIsoDate(activity.startDate),
        endDate: toIsoDate(activity.endDate),
        location: activity.location,
        description: activity.description,
        organizer: activity.organizer,
        participants: activity.participants.map((p) => ({
          id: p.id,
          memberId: p.memberId,
          fullName: `${p.member.firstName} ${p.member.lastName}`,
          unit: p.member.currentUnit,
          role: p.role,
          placement: p.placement,
          notes: p.notes,
          phoneDisplay: showContacts ? formatBihPhoneDisplay(p.member.phone) : 'Zaštićeno',
          guardians: showContacts
            ? p.member.guardians.map((g) => ({
                fullName: `${g.guardian.firstName} ${g.guardian.lastName}`,
                phoneDisplay: formatBihPhoneDisplay(g.guardian.phone),
              }))
            : [],
        })),
      },
    });
  });

  app.post('/', async (request, reply) => {
    if (!canEditMembers(request.user)) {
      throw new AppError(403, 'Nemate ovlaštenje za kreiranje aktivnosti.', 'FORBIDDEN');
    }
    const input = createActivitySchema.parse(request.body);
    const created = await prisma.activity.create({
      data: {
        name: input.name,
        activityTypeId: input.activityTypeId,
        startDate: new Date(`${input.startDate}T00:00:00Z`),
        endDate: input.endDate ? new Date(`${input.endDate}T00:00:00Z`) : null,
        location: input.location || null,
        description: input.description || null,
        organizer: input.organizer || null,
      },
      include: { activityType: true },
    });

    await logAudit({
      userId: request.user.id,
      action: 'CREATE',
      entityType: 'Activity',
      entityId: created.id,
      newValues: { name: created.name, startDate: input.startDate },
    });

    return reply.status(201).send({ activity: created });
  });

  app.put('/:id', async (request, reply) => {
    if (!canEditMembers(request.user)) {
      throw new AppError(403, 'Nemate ovlaštenje za uređivanje aktivnosti.', 'FORBIDDEN');
    }
    const { id } = request.params as { id: string };
    const input = updateActivitySchema.parse(request.body);
    const updated = await prisma.activity.update({
      where: { id },
      data: {
        name: input.name,
        activityTypeId: input.activityTypeId,
        startDate: new Date(`${input.startDate}T00:00:00Z`),
        endDate: input.endDate ? new Date(`${input.endDate}T00:00:00Z`) : null,
        location: input.location || null,
        description: input.description || null,
        organizer: input.organizer || null,
      },
      include: { activityType: true },
    });

    await logAudit({
      userId: request.user.id,
      action: 'UPDATE',
      entityType: 'Activity',
      entityId: id,
      newValues: { name: updated.name },
    });

    return reply.send({ activity: updated });
  });

  app.delete('/:id', async (request, reply) => {
    if (request.user.role !== 'ADMIN' && request.user.role !== 'TROOP_LEADER') {
      throw new AppError(403, 'Nemate ovlaštenje za brisanje aktivnosti.', 'FORBIDDEN');
    }
    const { id } = request.params as { id: string };
    await prisma.activity.delete({ where: { id } });
    await logAudit({ userId: request.user.id, action: 'DELETE', entityType: 'Activity', entityId: id });
    return reply.send({ ok: true });
  });

  app.post('/:id/participants', async (request, reply) => {
    if (!canEditMembers(request.user)) {
      throw new AppError(403, 'Nemate ovlaštenje za dodavanje učesnika.', 'FORBIDDEN');
    }
    const { id } = request.params as { id: string };
    const input = addActivityParticipantsSchema.parse(request.body);

    const existing = await prisma.activityParticipant.findMany({
      where: { activityId: id, memberId: { in: input.participants.map((p) => p.memberId) } },
      include: { member: true },
    });
    if (existing.length > 0 && input.participants.length === 1) {
      throw new AppError(
        409,
        `Član ${existing[0].member.firstName} ${existing[0].member.lastName} je već prijavljen na ovu aktivnost.`,
        'DUPLICATE_PARTICIPANT'
      );
    }

    const existingSet = new Set(existing.map((e) => e.memberId));
    let added = 0;
    for (const p of input.participants) {
      if (existingSet.has(p.memberId)) continue;
      await prisma.activityParticipant.create({
        data: {
          activityId: id,
          memberId: p.memberId,
          role: p.role,
          placement: p.placement || null,
          notes: p.notes || null,
        },
      });
      added++;
    }

    return reply.status(201).send({ ok: true, added, skipped: existing.length });
  });

  app.delete('/:id/participants/:memberId', async (request, reply) => {
    if (!canEditMembers(request.user)) {
      throw new AppError(403, 'Nemate ovlaštenje za uklanjanje učesnika.', 'FORBIDDEN');
    }
    const { id, memberId } = request.params as { id: string; memberId: string };
    await prisma.activityParticipant.delete({
      where: { memberId_activityId: { memberId, activityId: id } },
    });
    return reply.send({ ok: true });
  });
}
