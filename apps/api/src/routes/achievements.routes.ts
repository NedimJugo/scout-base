import type { FastifyInstance } from 'fastify';
import {
  assignAwardSchema,
  assignProgressionSchema,
  assignRoleSchema,
  assignSkillSchema,
  toIsoDate,
  validateProgressionAssignment,
} from '@scout-base/shared';
import { logAudit } from '../lib/audit.js';
import { authenticate } from '../lib/auth.js';
import { AppError } from '../lib/errors.js';
import { assertUnitAccess, canEditMembers, getUnitScopeFilter } from '../lib/privacy.js';
import { prisma } from '../lib/prisma.js';

function datesOverlap(
  startA: string,
  endA: string | null,
  startB: string,
  endB: string | null
): boolean {
  const effectiveEndA = endA ?? '9999-12-31';
  const effectiveEndB = endB ?? '9999-12-31';
  return startA <= effectiveEndB && startB <= effectiveEndA;
}

export async function achievementRoutes(app: FastifyInstance): Promise<void> {
  app.addHook('preHandler', authenticate);

  // ---------------- SKILLS (VJEŠTARSTVA) ----------------
  app.get('/skills', async (request, reply) => {
    const unitScope = getUnitScopeFilter(request.user);
    const items = await prisma.memberSkill.findMany({
      where: { member: { deletedAt: null, ...unitScope } },
      include: {
        member: { include: { currentUnit: true } },
        skill: true,
      },
      orderBy: { achievedDate: 'desc' },
    });

    return reply.send({
      items: items.map((i) => ({
        id: i.id,
        memberId: i.memberId,
        memberFullName: `${i.member.firstName} ${i.member.lastName}`,
        unit: i.member.currentUnit,
        skill: i.skill,
        achievedDate: toIsoDate(i.achievedDate),
        confirmedBy: i.confirmedBy,
        notes: i.notes,
      })),
    });
  });

  app.post('/skills', async (request, reply) => {
    if (!canEditMembers(request.user)) {
      throw new AppError(403, 'Nemate ovlaštenje za dodjelu vještarstava.', 'FORBIDDEN');
    }
    const input = assignSkillSchema.parse(request.body);
    const member = await prisma.member.findUnique({ where: { id: input.memberId } });
    if (!member) throw new AppError(404, 'Član nije pronađen.', 'NOT_FOUND');
    assertUnitAccess(request.user, member.currentUnitId);

    const joinIso = toIsoDate(member.joinDate);
    if (joinIso && input.achievedDate < joinIso) {
      throw new AppError(400, 'Datum sticanja vještarstva ne može biti prije datuma učlanjenja člana.', 'VALIDATION_ERROR', {
        achievedDate: ['Datum sticanja vještarstva ne može biti prije datuma učlanjenja člana'],
      });
    }

    const duplicate = await prisma.memberSkill.findUnique({
      where: { memberId_skillId: { memberId: input.memberId, skillId: input.skillId } },
    });
    if (duplicate) {
      throw new AppError(409, 'Član već posjeduje ovo vještarstvo. Isto vještarstvo se ne može dodati dvaput.', 'DUPLICATE_SKILL', {
        skillId: ['Član već posjeduje ovo vještarstvo'],
      });
    }

    const created = await prisma.memberSkill.create({
      data: {
        memberId: input.memberId,
        skillId: input.skillId,
        achievedDate: new Date(`${input.achievedDate}T00:00:00Z`),
        confirmedBy: input.confirmedBy || null,
        notes: input.notes || null,
      },
      include: { skill: true, member: true },
    });

    await logAudit({
      userId: request.user.id,
      action: 'CREATE',
      entityType: 'MemberSkill',
      entityId: created.id,
      newValues: { member: `${member.firstName} ${member.lastName}`, skill: created.skill.name },
    });

    return reply.status(201).send({ item: created });
  });

  app.delete('/skills/:id', async (request, reply) => {
    if (!canEditMembers(request.user)) throw new AppError(403, 'Nemate ovlaštenje.', 'FORBIDDEN');
    const { id } = request.params as { id: string };
    await prisma.memberSkill.delete({ where: { id } });
    await logAudit({ userId: request.user.id, action: 'DELETE', entityType: 'MemberSkill', entityId: id });
    return reply.send({ ok: true });
  });

  // ---------------- PROGRESSION (LZV) ----------------
  app.get('/progression', async (request, reply) => {
    const unitScope = getUnitScopeFilter(request.user);
    const items = await prisma.memberProgression.findMany({
      where: { member: { deletedAt: null, ...unitScope } },
      include: {
        member: { include: { currentUnit: true } },
        level: true,
      },
      orderBy: [{ achievedDate: 'desc' }, { level: { order: 'desc' } }],
    });

    return reply.send({
      items: items.map((i) => ({
        id: i.id,
        memberId: i.memberId,
        memberFullName: `${i.member.firstName} ${i.member.lastName}`,
        unit: i.member.currentUnit,
        level: i.level,
        achievedDate: toIsoDate(i.achievedDate),
        isOverride: i.isOverride,
        overrideReason: i.overrideReason,
        notes: i.notes,
      })),
    });
  });

  app.post('/progression', async (request, reply) => {
    if (!canEditMembers(request.user)) {
      throw new AppError(403, 'Nemate ovlaštenje za dodjelu LZV nivoa.', 'FORBIDDEN');
    }
    const input = assignProgressionSchema.parse(request.body);
    const [member, allLevels, existing] = await Promise.all([
      prisma.member.findUnique({ where: { id: input.memberId } }),
      prisma.progressionLevel.findMany({ orderBy: { order: 'asc' } }),
      prisma.memberProgression.findMany({
        where: { memberId: input.memberId },
        include: { level: true },
      }),
    ]);

    if (!member) throw new AppError(404, 'Član nije pronađen.', 'NOT_FOUND');
    assertUnitAccess(request.user, member.currentUnitId);

    const targetLevel = allLevels.find((l) => l.id === input.levelId);
    if (!targetLevel) throw new AppError(404, 'LZV nivo nije pronađen.', 'NOT_FOUND');

    const joinIso = toIsoDate(member.joinDate);
    if (joinIso && input.achievedDate < joinIso) {
      throw new AppError(400, 'Datum sticanja LZV nivoa ne može biti prije datuma učlanjenja.', 'VALIDATION_ERROR', {
        achievedDate: ['Datum sticanja LZV nivoa ne može biti prije datuma učlanjenja'],
      });
    }

    const validation = validateProgressionAssignment({
      targetLevel,
      achievedDate: input.achievedDate,
      allLevels,
      existingRecords: existing.map((e) => ({
        levelId: e.levelId,
        levelName: e.level.name,
        order: e.level.order,
        achievedDate: toIsoDate(e.achievedDate)!,
      })),
      overrideException: input.overrideException,
    });

    if (!validation.valid) {
      throw new AppError(
        validation.canOverride ? 422 : 409,
        validation.error ?? 'LZV redoslijed nije zadovoljen.',
        validation.canOverride ? 'LZV_ORDER_OVERRIDE_REQUIRED' : 'DUPLICATE_PROGRESSION',
        { levelId: [validation.error ?? 'Neispravan redoslijed'] },
        { canOverride: validation.canOverride }
      );
    }

    const created = await prisma.memberProgression.create({
      data: {
        memberId: input.memberId,
        levelId: input.levelId,
        achievedDate: new Date(`${input.achievedDate}T00:00:00Z`),
        isOverride: Boolean(input.overrideException && validation.warning),
        overrideReason: input.overrideReason || validation.warning || null,
        notes: input.notes || null,
      },
      include: { level: true },
    });

    await logAudit({
      userId: request.user.id,
      action: 'CREATE',
      entityType: 'MemberProgression',
      entityId: created.id,
      newValues: {
        member: `${member.firstName} ${member.lastName}`,
        level: targetLevel.name,
        isOverride: created.isOverride,
      },
    });

    return reply.status(201).send({ item: created, warning: validation.warning });
  });

  app.delete('/progression/:id', async (request, reply) => {
    if (!canEditMembers(request.user)) throw new AppError(403, 'Nemate ovlaštenje.', 'FORBIDDEN');
    const { id } = request.params as { id: string };
    await prisma.memberProgression.delete({ where: { id } });
    await logAudit({ userId: request.user.id, action: 'DELETE', entityType: 'MemberProgression', entityId: id });
    return reply.send({ ok: true });
  });

  // ---------------- AWARDS (PRIZNANJA) ----------------
  app.get('/awards', async (request, reply) => {
    const unitScope = getUnitScopeFilter(request.user);
    const items = await prisma.memberAward.findMany({
      where: { member: { deletedAt: null, ...unitScope } },
      include: {
        member: { include: { currentUnit: true } },
        award: true,
      },
      orderBy: { awardedDate: 'desc' },
    });

    return reply.send({
      items: items.map((i) => ({
        id: i.id,
        memberId: i.memberId,
        memberFullName: `${i.member.firstName} ${i.member.lastName}`,
        unit: i.member.currentUnit,
        award: i.award,
        awardedDate: toIsoDate(i.awardedDate),
        justification: i.justification,
      })),
    });
  });

  app.post('/awards', async (request, reply) => {
    if (request.user.role !== 'ADMIN' && request.user.role !== 'TROOP_LEADER') {
      throw new AppError(403, 'Samo administrator ili starješina može dodjeljivati priznanja.', 'FORBIDDEN');
    }
    const input = assignAwardSchema.parse(request.body);
    const member = await prisma.member.findUnique({ where: { id: input.memberId } });
    if (!member) throw new AppError(404, 'Član nije pronađen.', 'NOT_FOUND');

    const joinIso = toIsoDate(member.joinDate);
    if (joinIso && input.awardedDate < joinIso) {
      throw new AppError(400, 'Datum dodjele priznanja ne može biti prije datuma učlanjenja.', 'VALIDATION_ERROR', {
        awardedDate: ['Datum dodjele priznanja ne može biti prije datuma učlanjenja'],
      });
    }

    const dup = await prisma.memberAward.findUnique({
      where: { memberId_awardId: { memberId: input.memberId, awardId: input.awardId } },
    });
    if (dup) {
      throw new AppError(409, 'Član je već dobio ovo priznanje/odlikovanje.', 'DUPLICATE_AWARD', {
        awardId: ['Isto priznanje se ne može dodijeliti dvaput'],
      });
    }

    const created = await prisma.memberAward.create({
      data: {
        memberId: input.memberId,
        awardId: input.awardId,
        awardedDate: new Date(`${input.awardedDate}T00:00:00Z`),
        justification: input.justification || null,
      },
      include: { award: true },
    });

    await logAudit({
      userId: request.user.id,
      action: 'CREATE',
      entityType: 'MemberAward',
      entityId: created.id,
      newValues: { member: `${member.firstName} ${member.lastName}`, award: created.award.name },
    });

    return reply.status(201).send({ item: created });
  });

  app.delete('/awards/:id', async (request, reply) => {
    if (request.user.role !== 'ADMIN' && request.user.role !== 'TROOP_LEADER') {
      throw new AppError(403, 'Nemate ovlaštenje.', 'FORBIDDEN');
    }
    const { id } = request.params as { id: string };
    await prisma.memberAward.delete({ where: { id } });
    await logAudit({ userId: request.user.id, action: 'DELETE', entityType: 'MemberAward', entityId: id });
    return reply.send({ ok: true });
  });

  // ---------------- ROLES (FUNKCIJE & HISTORIJA) ----------------
  app.get('/roles', async (request, reply) => {
    const unitScope = getUnitScopeFilter(request.user);
    const items = await prisma.memberRole.findMany({
      where: { member: { deletedAt: null, ...unitScope } },
      include: { member: { include: { currentUnit: true } }, role: true },
      orderBy: [{ endDate: 'asc' }, { startDate: 'desc' }],
    });

    return reply.send({
      items: items.map((i) => ({
        id: i.id,
        memberId: i.memberId,
        memberFullName: `${i.member.firstName} ${i.member.lastName}`,
        unit: i.member.currentUnit,
        role: i.role,
        startDate: toIsoDate(i.startDate),
        endDate: toIsoDate(i.endDate),
        isCurrent: i.endDate === null,
        notes: i.notes,
      })),
    });
  });

  app.post('/roles', async (request, reply) => {
    if (request.user.role !== 'ADMIN' && request.user.role !== 'TROOP_LEADER') {
      throw new AppError(403, 'Samo administrator ili starješina može dodjeljivati funkcije.', 'FORBIDDEN');
    }
    const input = assignRoleSchema.parse(request.body);
    const [member, role] = await Promise.all([
      prisma.member.findUnique({ where: { id: input.memberId } }),
      prisma.role.findUnique({ where: { id: input.roleId } }),
    ]);
    if (!member) throw new AppError(404, 'Član nije pronađen.', 'NOT_FOUND');
    if (!role) throw new AppError(404, 'Funkcija nije pronađena.', 'NOT_FOUND');

    // 1. Check overlapping periods for same member & same role
    const memberSameRole = await prisma.memberRole.findMany({
      where: { memberId: input.memberId, roleId: input.roleId },
    });
    for (const existing of memberSameRole) {
      if (
        datesOverlap(
          input.startDate,
          input.endDate ?? null,
          toIsoDate(existing.startDate)!,
          toIsoDate(existing.endDate)
        )
      ) {
        throw new AppError(
          409,
          `Period funkcije "${role.name}" se preklapa s već postojećim mandatom ovog člana.`,
          'ROLE_OVERLAP',
          { startDate: ['Periodi iste funkcije za istog člana se ne smiju preklapati'] }
        );
      }
    }

    // 2. If role.isUniqueActive (e.g. Starješina), only one person can hold it at the same time
    if (role.isUniqueActive) {
      const otherHolders = await prisma.memberRole.findMany({
        where: { roleId: input.roleId, memberId: { not: input.memberId } },
        include: { member: true },
      });
      for (const holder of otherHolders) {
        if (
          datesOverlap(
            input.startDate,
            input.endDate ?? null,
            toIsoDate(holder.startDate)!,
            toIsoDate(holder.endDate)
          )
        ) {
          throw new AppError(
            409,
            `Funkciju "${role.name}" u tom periodu već obavlja ${holder.member.firstName} ${holder.member.lastName}. Zatvorite prethodni mandat prije dodjele novog.`,
            'UNIQUE_ROLE_CONFLICT',
            { roleId: [`Funkciju "${role.name}" smije obavljati samo jedna osoba u isto vrijeme`] }
          );
        }
      }
    }

    const created = await prisma.memberRole.create({
      data: {
        memberId: input.memberId,
        roleId: input.roleId,
        startDate: new Date(`${input.startDate}T00:00:00Z`),
        endDate: input.endDate ? new Date(`${input.endDate}T00:00:00Z`) : null,
        notes: input.notes || null,
      },
      include: { role: true },
    });

    await logAudit({
      userId: request.user.id,
      action: 'CREATE',
      entityType: 'MemberRole',
      entityId: created.id,
      newValues: { member: `${member.firstName} ${member.lastName}`, role: role.name },
    });

    return reply.status(201).send({ item: created });
  });

  app.delete('/roles/:id', async (request, reply) => {
    if (request.user.role !== 'ADMIN' && request.user.role !== 'TROOP_LEADER') {
      throw new AppError(403, 'Nemate ovlaštenje.', 'FORBIDDEN');
    }
    const { id } = request.params as { id: string };
    await prisma.memberRole.delete({ where: { id } });
    await logAudit({ userId: request.user.id, action: 'DELETE', entityType: 'MemberRole', entityId: id });
    return reply.send({ ok: true });
  });
}
