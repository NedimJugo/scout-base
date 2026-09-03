import type { Prisma } from '@prisma/client';
import type { FastifyInstance } from 'fastify';
import {
  bulkMemberActionSchema,
  calculateAge,
  createMemberSchema,
  formatAgeBs,
  formatBihPhoneDisplay,
  getCategoryForDob,
  getDefaultUnitNameForDob,
  toIsoDate,
  updateMemberSchema,
  type GuardianInput,
} from '@scout-base/shared';
import { logAudit } from '../lib/audit.js';
import { authenticate, type AuthUser } from '../lib/auth.js';
import { AppError } from '../lib/errors.js';
import { assertUnitAccess, canEditMembers, canViewContacts, getUnitScopeFilter } from '../lib/privacy.js';
import { prisma } from '../lib/prisma.js';

interface MemberListQuery {
  search?: string;
  unitId?: string;
  category?: string;
  active?: string;
  gender?: string;
  roleId?: string;
  birthYear?: string;
  feeStatus?: string;
  feeYear?: string;
  includeDeleted?: string;
  sortBy?: string;
  sortDir?: 'asc' | 'desc';
  page?: string;
  pageSize?: string;
}

async function syncGuardiansForMember(memberId: string, guardians: GuardianInput[]) {
  await prisma.memberGuardian.deleteMany({ where: { memberId } });
  for (const g of guardians) {
    // Reuse existing guardian by normalized phone to naturally support siblings!
    let existing = await prisma.guardian.findFirst({ where: { phone: g.phone } });
    if (existing) {
      existing = await prisma.guardian.update({
        where: { id: existing.id },
        data: { firstName: g.firstName, lastName: g.lastName, email: g.email ?? existing.email },
      });
    } else {
      existing = await prisma.guardian.create({
        data: {
          firstName: g.firstName,
          lastName: g.lastName,
          phone: g.phone,
          email: g.email ?? null,
        },
      });
    }
    await prisma.memberGuardian.upsert({
      where: { memberId_guardianId: { memberId, guardianId: existing.id } },
      update: { relation: g.relation },
      create: { memberId, guardianId: existing.id, relation: g.relation },
    });
  }
}

function serializeMemberSummary(
  m: Prisma.MemberGetPayload<{
    include: {
      currentUnit: true;
      guardians: { include: { guardian: true } };
      roles: { where: { endDate: null }; include: { role: true } };
      fees: true;
      _count: { select: { participations: true; skills: true; progressions: true; awards: true } };
    };
  }>,
  user: AuthUser,
  feeYear: number
) {
  const showContacts = canViewContacts(user);
  const age = calculateAge(m.dateOfBirth);
  const category = getCategoryForDob(m.dateOfBirth);
  const recommendedUnitName = getDefaultUnitNameForDob(m.dateOfBirth);
  const yearFee = m.fees.find((f) => f.year === feeYear);

  return {
    id: m.id,
    firstName: m.firstName,
    lastName: m.lastName,
    fullName: `${m.firstName} ${m.lastName}`,
    nickname: m.nickname,
    gender: m.gender,
    dateOfBirth: toIsoDate(m.dateOfBirth),
    joinDate: toIsoDate(m.joinDate),
    ageYears: age?.years ?? null,
    ageText: formatAgeBs(m.dateOfBirth),
    categoryCode: category.code,
    categoryLabel: category.label,
    recommendedUnitName,
    unit: m.currentUnit
      ? {
          id: m.currentUnit.id,
          name: m.currentUnit.name,
          color: m.currentUnit.color,
          icon: m.currentUnit.icon,
        }
      : null,
    phone: showContacts ? m.phone : null,
    phoneDisplay: showContacts ? formatBihPhoneDisplay(m.phone) : 'Zaštićeno',
    email: showContacts ? m.email : null,
    active: m.active,
    isHistorical: m.isHistorical,
    deletedAt: m.deletedAt ? m.deletedAt.toISOString() : null,
    guardians: showContacts
      ? m.guardians.map((mg) => ({
          id: mg.guardian.id,
          firstName: mg.guardian.firstName,
          lastName: mg.guardian.lastName,
          fullName: `${mg.guardian.firstName} ${mg.guardian.lastName}`,
          phone: mg.guardian.phone,
          phoneDisplay: formatBihPhoneDisplay(mg.guardian.phone),
          email: mg.guardian.email,
          relation: mg.relation,
        }))
      : [],
    guardianCount: m.guardians.length,
    currentRoles: m.roles.map((r) => ({ id: r.role.id, name: r.role.name })),
    feeStatus: yearFee?.status ?? 'UNPAID',
    dataProcessingConsent: m.dataProcessingConsent,
    photoConsent: m.photoConsent,
    counts: m._count,
  };
}

export async function memberRoutes(app: FastifyInstance): Promise<void> {
  app.addHook('preHandler', authenticate);

  // List members with search, filters, sorting, pagination
  app.get('/', async (request, reply) => {
    const query = request.query as MemberListQuery;
    const unitScope = getUnitScopeFilter(request.user);
    const feeYear = query.feeYear ? Number(query.feeYear) : new Date().getUTCFullYear();
    const page = Math.max(1, Number(query.page ?? 1));
    const pageSize = Math.min(200, Math.max(5, Number(query.pageSize ?? 25)));

    const where: Prisma.MemberWhereInput = {
      ...unitScope,
      deletedAt: query.includeDeleted === 'true' && request.user.role === 'ADMIN' ? undefined : null,
    };

    if (query.search?.trim()) {
      const s = query.search.trim();
      where.OR = [
        { firstName: { contains: s, mode: 'insensitive' } },
        { lastName: { contains: s, mode: 'insensitive' } },
        { nickname: { contains: s, mode: 'insensitive' } },
        { phone: { contains: s } },
      ];
    }

    if (query.unitId && request.user.role !== 'UNIT_LEADER') {
      where.currentUnitId = query.unitId === 'NONE' ? null : query.unitId;
    }
    if (query.active === 'true') where.active = true;
    if (query.active === 'false') where.active = false;
    if (query.gender && ['MALE', 'FEMALE', 'OTHER'].includes(query.gender)) {
      where.gender = query.gender as 'MALE' | 'FEMALE' | 'OTHER';
    }
    if (query.roleId) {
      where.roles = { some: { roleId: query.roleId, endDate: null } };
    }
    if (query.birthYear && /^\d{4}$/.test(query.birthYear)) {
      const y = Number(query.birthYear);
      where.dateOfBirth = {
        gte: new Date(Date.UTC(y, 0, 1)),
        lte: new Date(Date.UTC(y, 11, 31)),
      };
    }

    const allMatching = await prisma.member.findMany({
      where,
      include: {
        currentUnit: true,
        guardians: { include: { guardian: true } },
        roles: { where: { endDate: null }, include: { role: true } },
        fees: { where: { year: feeYear } },
        _count: { select: { participations: true, skills: true, progressions: true, awards: true } },
      },
      orderBy: [{ lastName: 'asc' }, { firstName: 'asc' }],
    });

    let serialized = allMatching.map((m) => serializeMemberSummary(m, request.user, feeYear));

    // Computed filters (category & feeStatus)
    if (query.category) {
      serialized = serialized.filter((m) => m.categoryCode === query.category);
    }
    if (query.feeStatus && ['PAID', 'PARTIAL', 'UNPAID'].includes(query.feeStatus)) {
      serialized = serialized.filter((m) => m.feeStatus === query.feeStatus);
    }

    // Sorting
    const sortDir = query.sortDir === 'desc' ? -1 : 1;
    if (query.sortBy) {
      serialized.sort((a, b) => {
        switch (query.sortBy) {
          case 'fullName':
            return a.fullName.localeCompare(b.fullName, 'bs') * sortDir;
          case 'ageYears':
            return ((a.ageYears ?? -1) - (b.ageYears ?? -1)) * sortDir;
          case 'unit':
            return (a.unit?.name ?? 'ZZZ').localeCompare(b.unit?.name ?? 'ZZZ', 'bs') * sortDir;
          case 'joinDate':
            return (a.joinDate ?? '').localeCompare(b.joinDate ?? '') * sortDir;
          case 'active':
            return (Number(a.active) - Number(b.active)) * sortDir;
          default:
            return 0;
        }
      });
    }

    const total = serialized.length;
    const start = (page - 1) * pageSize;
    const items = serialized.slice(start, start + pageSize);

    return reply.send({
      items,
      pagination: {
        page,
        pageSize,
        total,
        totalPages: Math.max(1, Math.ceil(total / pageSize)),
      },
    });
  });

  // Member profile ("Izviđačka knjižica") + unified chronological timeline
  app.get('/:id', async (request, reply) => {
    const { id } = request.params as { id: string };
    const member = await prisma.member.findUnique({
      where: { id },
      include: {
        currentUnit: true,
        guardians: { include: { guardian: { include: { members: { include: { member: { select: { id: true, firstName: true, lastName: true } } } } } } } },
        unitHistory: { include: { unit: true }, orderBy: { startDate: 'desc' } },
        roles: { include: { role: true }, orderBy: { startDate: 'desc' } },
        participations: {
          include: { activity: { include: { activityType: true } } },
          orderBy: { activity: { startDate: 'desc' } },
        },
        skills: { include: { skill: true }, orderBy: { achievedDate: 'desc' } },
        progressions: { include: { level: true }, orderBy: { level: { order: 'asc' } } },
        awards: { include: { award: true }, orderBy: { awardedDate: 'desc' } },
        fees: { orderBy: { year: 'desc' } },
      },
    });

    if (!member) {
      throw new AppError(404, 'Član nije pronađen.', 'NOT_FOUND');
    }
    assertUnitAccess(request.user, member.currentUnitId);

    const showContacts = canViewContacts(request.user);
    const [allSkills, allLevels] = await Promise.all([
      prisma.skill.findMany({ orderBy: { name: 'asc' } }),
      prisma.progressionLevel.findMany({ orderBy: { order: 'asc' } }),
    ]);

    // Build unified chronological timeline
    const timeline: Array<{
      id: string;
      type: 'JOIN' | 'UNIT' | 'ACTIVITY' | 'SKILL' | 'PROGRESSION' | 'ROLE' | 'AWARD' | 'EXIT';
      date: string;
      title: string;
      subtitle?: string;
      color: string;
    }> = [];

    if (member.joinDate) {
      timeline.push({
        id: `join-${member.id}`,
        type: 'JOIN',
        date: toIsoDate(member.joinDate)!,
        title: 'Učlanjenje u odred',
        subtitle: 'Početak izviđačkog puta',
        color: '#1F3D2B',
      });
    }
    for (const uh of member.unitHistory) {
      timeline.push({
        id: `unit-${uh.id}`,
        type: 'UNIT',
        date: toIsoDate(uh.startDate)!,
        title: `Prelazak u vod ${uh.unit.name}`,
        subtitle: uh.isManualOverride ? 'Ručni raspored (override)' : undefined,
        color: uh.unit.color,
      });
    }
    for (const p of member.participations) {
      timeline.push({
        id: `act-${p.id}`,
        type: 'ACTIVITY',
        date: toIsoDate(p.activity.startDate)!,
        title: p.activity.name,
        subtitle: [p.activity.activityType.name, p.placement].filter(Boolean).join(' · '),
        color: p.activity.activityType.color,
      });
    }
    for (const s of member.skills) {
      timeline.push({
        id: `skill-${s.id}`,
        type: 'SKILL',
        date: toIsoDate(s.achievedDate)!,
        title: `Stečeno vještarstvo: ${s.skill.name}`,
        subtitle: s.confirmedBy ? `Potvrdio/la: ${s.confirmedBy}` : undefined,
        color: s.skill.color,
      });
    }
    for (const pr of member.progressions) {
      timeline.push({
        id: `lzv-${pr.id}`,
        type: 'PROGRESSION',
        date: toIsoDate(pr.achievedDate)!,
        title: `LZV nivo: ${pr.level.name}`,
        subtitle: pr.isOverride ? `Izuzetak: ${pr.overrideReason ?? 'odobreno'}` : undefined,
        color: pr.level.color,
      });
    }
    for (const r of member.roles) {
      timeline.push({
        id: `role-${r.id}`,
        type: 'ROLE',
        date: toIsoDate(r.startDate)!,
        title: `Funkcija: ${r.role.name}`,
        subtitle: r.endDate ? `Do ${toIsoDate(r.endDate)}` : 'Aktivna funkcija',
        color: '#6B7F4E',
      });
    }
    for (const a of member.awards) {
      timeline.push({
        id: `award-${a.id}`,
        type: 'AWARD',
        date: toIsoDate(a.awardedDate)!,
        title: `Priznanje: ${a.award.name}`,
        subtitle: a.justification ?? undefined,
        color: a.award.color,
      });
    }
    if (member.exitDate) {
      timeline.push({
        id: `exit-${member.id}`,
        type: 'EXIT',
        date: toIsoDate(member.exitDate)!,
        title: 'Prestanak aktivnog članstva',
        subtitle: member.exitReason ?? undefined,
        color: '#8B3A2B',
      });
    }
    timeline.sort((a, b) => b.date.localeCompare(a.date));

    const category = getCategoryForDob(member.dateOfBirth);
    const age = calculateAge(member.dateOfBirth);

    return reply.send({
      member: {
        id: member.id,
        firstName: member.firstName,
        lastName: member.lastName,
        fullName: `${member.firstName} ${member.lastName}`,
        nickname: member.nickname,
        gender: member.gender,
        dateOfBirth: toIsoDate(member.dateOfBirth),
        joinDate: toIsoDate(member.joinDate),
        ageYears: age?.years ?? null,
        ageText: formatAgeBs(member.dateOfBirth),
        categoryCode: category.code,
        categoryLabel: category.label,
        recommendedUnitName: category.defaultUnitName,
        phone: showContacts ? member.phone : null,
        phoneDisplay: showContacts ? formatBihPhoneDisplay(member.phone) : 'Zaštićeno',
        email: showContacts ? member.email : null,
        address: showContacts ? member.address : null,
        active: member.active,
        isHistorical: member.isHistorical,
        exitDate: toIsoDate(member.exitDate),
        exitReason: member.exitReason,
        notes: member.notes,
        photoUrl: member.photoUrl,
        dataProcessingConsent: member.dataProcessingConsent,
        dataProcessingConsentDate: toIsoDate(member.dataProcessingConsentDate),
        photoConsent: member.photoConsent,
        photoConsentDate: toIsoDate(member.photoConsentDate),
        deletedAt: member.deletedAt ? member.deletedAt.toISOString() : null,
        currentUnit: member.currentUnit,
        guardians: showContacts
          ? member.guardians.map((mg) => ({
              id: mg.guardian.id,
              firstName: mg.guardian.firstName,
              lastName: mg.guardian.lastName,
              fullName: `${mg.guardian.firstName} ${mg.guardian.lastName}`,
              phone: mg.guardian.phone,
              phoneDisplay: formatBihPhoneDisplay(mg.guardian.phone),
              email: mg.guardian.email,
              relation: mg.relation,
              otherChildren: mg.guardian.members
                .filter((x) => x.member.id !== member.id)
                .map((x) => ({ id: x.member.id, fullName: `${x.member.firstName} ${x.member.lastName}` })),
            }))
          : [],
        unitHistory: member.unitHistory.map((uh) => ({
          id: uh.id,
          unit: uh.unit,
          startDate: toIsoDate(uh.startDate),
          endDate: toIsoDate(uh.endDate),
          isManualOverride: uh.isManualOverride,
          notes: uh.notes,
        })),
        roles: member.roles.map((r) => ({
          id: r.id,
          roleId: r.roleId,
          roleName: r.role.name,
          startDate: toIsoDate(r.startDate),
          endDate: toIsoDate(r.endDate),
          notes: r.notes,
        })),
        participations: member.participations.map((p) => ({
          id: p.id,
          activityId: p.activityId,
          activityName: p.activity.name,
          activityType: p.activity.activityType.name,
          activityColor: p.activity.activityType.color,
          startDate: toIsoDate(p.activity.startDate),
          role: p.role,
          placement: p.placement,
        })),
        skills: member.skills.map((ms) => ({
          id: ms.id,
          skillId: ms.skillId,
          name: ms.skill.name,
          color: ms.skill.color,
          icon: ms.skill.icon,
          achievedDate: toIsoDate(ms.achievedDate),
          confirmedBy: ms.confirmedBy,
        })),
        progressions: member.progressions.map((mp) => ({
          id: mp.id,
          levelId: mp.levelId,
          name: mp.level.name,
          order: mp.level.order,
          color: mp.level.color,
          achievedDate: toIsoDate(mp.achievedDate),
          isOverride: mp.isOverride,
          overrideReason: mp.overrideReason,
        })),
        awards: member.awards.map((ma) => ({
          id: ma.id,
          awardId: ma.awardId,
          name: ma.award.name,
          color: ma.award.color,
          awardedDate: toIsoDate(ma.awardedDate),
          justification: ma.justification,
        })),
        fees: member.fees.map((f) => ({
          id: f.id,
          year: f.year,
          amount: Number(f.amount),
          paidAmount: Number(f.paidAmount),
          status: f.status,
          paymentDate: toIsoDate(f.paymentDate),
          paymentMethod: f.paymentMethod,
          notes: f.notes,
        })),
      },
      catalogs: {
        allSkills,
        allLevels,
      },
      timeline,
    });
  });

  // Create member
  app.post('/', async (request, reply) => {
    if (!canEditMembers(request.user)) {
      throw new AppError(403, 'Nemate ovlaštenje za dodavanje članova.', 'FORBIDDEN');
    }

    const input = createMemberSchema.parse(request.body);

    // If UNIT_LEADER, force or check their unit
    const targetUnitId =
      request.user.role === 'UNIT_LEADER' ? request.user.unitId : input.unitId ?? null;
    if (request.user.role === 'UNIT_LEADER' && input.unitId && input.unitId !== request.user.unitId) {
      throw new AppError(403, 'Vođa voda može dodavati članove samo u svoj vod.', 'UNIT_SCOPE_FORBIDDEN');
    }

    // Duplicate warning check: same firstName, lastName, dateOfBirth
    if (!input.confirmDuplicate) {
      const existingDuplicate = await prisma.member.findFirst({
        where: {
          deletedAt: null,
          firstName: { equals: input.firstName, mode: 'insensitive' },
          lastName: { equals: input.lastName, mode: 'insensitive' },
          dateOfBirth: new Date(`${input.dateOfBirth}T00:00:00Z`),
        },
      });
      if (existingDuplicate) {
        throw new AppError(
          409,
          `Član "${input.firstName} ${input.lastName}" s istim datumom rođenja već postoji u evidenciji. Potvrdite ako zaista želite kreirati novi zapis.`,
          'DUPLICATE_WARNING',
          undefined,
          { existingMemberId: existingDuplicate.id }
        );
      }
    }

    // Determine recommended unit if none passed
    let resolvedUnitId = targetUnitId;
    if (!resolvedUnitId) {
      const recName = getDefaultUnitNameForDob(input.dateOfBirth);
      if (recName) {
        const u = await prisma.unit.findUnique({ where: { name: recName } });
        resolvedUnitId = u?.id ?? null;
      }
    }

    const created = await prisma.member.create({
      data: {
        firstName: input.firstName,
        lastName: input.lastName,
        nickname: input.nickname || null,
        gender: input.gender,
        dateOfBirth: new Date(`${input.dateOfBirth}T00:00:00Z`),
        joinDate: input.joinDate ? new Date(`${input.joinDate}T00:00:00Z`) : new Date(),
        phone: input.phone ?? null,
        email: input.email ?? null,
        address: input.address || null,
        active: input.active,
        exitDate: input.exitDate ? new Date(`${input.exitDate}T00:00:00Z`) : null,
        exitReason: input.exitReason || null,
        notes: input.notes || null,
        photoUrl: input.photoUrl || null,
        currentUnitId: resolvedUnitId,
        dataProcessingConsent: input.dataProcessingConsent,
        dataProcessingConsentDate: input.dataProcessingConsentDate
          ? new Date(`${input.dataProcessingConsentDate}T00:00:00Z`)
          : null,
        photoConsent: input.photoConsent,
        photoConsentDate: input.photoConsentDate
          ? new Date(`${input.photoConsentDate}T00:00:00Z`)
          : null,
      },
    });

    if (input.guardians.length > 0) {
      await syncGuardiansForMember(created.id, input.guardians);
    }

    if (resolvedUnitId) {
      const recName = getDefaultUnitNameForDob(input.dateOfBirth);
      const assignedUnit = await prisma.unit.findUnique({ where: { id: resolvedUnitId } });
      await prisma.memberUnitHistory.create({
        data: {
          memberId: created.id,
          unitId: resolvedUnitId,
          startDate: created.joinDate ?? new Date(),
          isManualOverride: Boolean(recName && assignedUnit && assignedUnit.name !== recName),
        },
      });
    }

    await logAudit({
      userId: request.user.id,
      action: 'CREATE',
      entityType: 'Member',
      entityId: created.id,
      newValues: { firstName: created.firstName, lastName: created.lastName, unitId: resolvedUnitId },
    });

    return reply.status(201).send({ id: created.id, member: created });
  });

  // Update member
  app.put('/:id', async (request, reply) => {
    if (!canEditMembers(request.user)) {
      throw new AppError(403, 'Nemate ovlaštenje za uređivanje članova.', 'FORBIDDEN');
    }
    const { id } = request.params as { id: string };
    const existing = await prisma.member.findUnique({ where: { id } });
    if (!existing) throw new AppError(404, 'Član nije pronađen.', 'NOT_FOUND');
    assertUnitAccess(request.user, existing.currentUnitId);

    const input = updateMemberSchema.parse(request.body);

    const updated = await prisma.member.update({
      where: { id },
      data: {
        firstName: input.firstName ?? existing.firstName,
        lastName: input.lastName ?? existing.lastName,
        nickname: input.nickname !== undefined ? input.nickname || null : existing.nickname,
        gender: input.gender ?? existing.gender,
        dateOfBirth: input.dateOfBirth
          ? new Date(`${input.dateOfBirth}T00:00:00Z`)
          : existing.dateOfBirth,
        joinDate:
          input.joinDate !== undefined
            ? input.joinDate
              ? new Date(`${input.joinDate}T00:00:00Z`)
              : null
            : existing.joinDate,
        phone: input.phone !== undefined ? input.phone : existing.phone,
        email: input.email !== undefined ? input.email : existing.email,
        address: input.address !== undefined ? input.address || null : existing.address,
        active: input.active ?? existing.active,
        exitDate:
          input.exitDate !== undefined
            ? input.exitDate
              ? new Date(`${input.exitDate}T00:00:00Z`)
              : null
            : existing.exitDate,
        exitReason: input.exitReason !== undefined ? input.exitReason || null : existing.exitReason,
        notes: input.notes !== undefined ? input.notes || null : existing.notes,
        photoUrl: input.photoUrl !== undefined ? input.photoUrl || null : existing.photoUrl,
        currentUnitId:
          input.unitId !== undefined && request.user.role !== 'UNIT_LEADER'
            ? input.unitId
            : existing.currentUnitId,
        dataProcessingConsent: input.dataProcessingConsent ?? existing.dataProcessingConsent,
        dataProcessingConsentDate:
          input.dataProcessingConsentDate !== undefined
            ? input.dataProcessingConsentDate
              ? new Date(`${input.dataProcessingConsentDate}T00:00:00Z`)
              : null
            : existing.dataProcessingConsentDate,
        photoConsent: input.photoConsent ?? existing.photoConsent,
        photoConsentDate:
          input.photoConsentDate !== undefined
            ? input.photoConsentDate
              ? new Date(`${input.photoConsentDate}T00:00:00Z`)
              : null
            : existing.photoConsentDate,
      },
    });

    if (input.guardians !== undefined) {
      await syncGuardiansForMember(id, input.guardians);
    }

    // Track unit change in member_unit_history
    if (
      input.unitId !== undefined &&
      input.unitId !== existing.currentUnitId &&
      request.user.role !== 'UNIT_LEADER'
    ) {
      const today = new Date();
      await prisma.memberUnitHistory.updateMany({
        where: { memberId: id, endDate: null },
        data: { endDate: today },
      });
      if (input.unitId) {
        const recName = getDefaultUnitNameForDob(updated.dateOfBirth);
        const unit = await prisma.unit.findUnique({ where: { id: input.unitId } });
        await prisma.memberUnitHistory.create({
          data: {
            memberId: id,
            unitId: input.unitId,
            startDate: today,
            isManualOverride: Boolean(recName && unit && unit.name !== recName),
          },
        });
      }
    }

    await logAudit({
      userId: request.user.id,
      action: 'UPDATE',
      entityType: 'Member',
      entityId: id,
      oldValues: {
        firstName: existing.firstName,
        lastName: existing.lastName,
        active: existing.active,
        currentUnitId: existing.currentUnitId,
      },
      newValues: {
        firstName: updated.firstName,
        lastName: updated.lastName,
        active: updated.active,
        currentUnitId: updated.currentUnitId,
      },
    });

    return reply.send({ member: updated });
  });

  // Soft delete member
  app.delete('/:id', async (request, reply) => {
    if (!canEditMembers(request.user)) {
      throw new AppError(403, 'Nemate ovlaštenje za brisanje članova.', 'FORBIDDEN');
    }
    const { id } = request.params as { id: string };
    const existing = await prisma.member.findUnique({ where: { id } });
    if (!existing) throw new AppError(404, 'Član nije pronađen.', 'NOT_FOUND');
    assertUnitAccess(request.user, existing.currentUnitId);

    await prisma.member.update({
      where: { id },
      data: { deletedAt: new Date(), active: false },
    });

    await logAudit({
      userId: request.user.id,
      action: 'DELETE',
      entityType: 'Member',
      entityId: id,
      oldValues: { firstName: existing.firstName, lastName: existing.lastName },
    });

    return reply.send({ ok: true });
  });

  // Restore soft-deleted member
  app.post('/:id/restore', async (request, reply) => {
    if (request.user.role !== 'ADMIN' && request.user.role !== 'TROOP_LEADER') {
      throw new AppError(403, 'Samo administrator ili starješina može vratiti obrisanog člana.', 'FORBIDDEN');
    }
    const { id } = request.params as { id: string };
    await prisma.member.update({
      where: { id },
      data: { deletedAt: null },
    });

    await logAudit({
      userId: request.user.id,
      action: 'RESTORE',
      entityType: 'Member',
      entityId: id,
    });

    return reply.send({ ok: true });
  });

  // Bulk actions
  app.post('/bulk', async (request, reply) => {
    if (!canEditMembers(request.user)) {
      throw new AppError(403, 'Nemate ovlaštenje za masovne akcije.', 'FORBIDDEN');
    }

    const input = bulkMemberActionSchema.parse(request.body);
    let affected = 0;

    switch (input.action) {
      case 'CHANGE_UNIT': {
        if (request.user.role === 'UNIT_LEADER') {
          throw new AppError(403, 'Vođa voda ne može prebacivati članove u druge vodove.', 'FORBIDDEN');
        }
        const today = new Date();
        for (const memberId of input.memberIds) {
          await prisma.member.update({
            where: { id: memberId },
            data: { currentUnitId: input.unitId },
          });
          await prisma.memberUnitHistory.updateMany({
            where: { memberId, endDate: null },
            data: { endDate: today },
          });
          if (input.unitId) {
            await prisma.memberUnitHistory.create({
              data: { memberId, unitId: input.unitId, startDate: today, isManualOverride: true },
            });
          }
          affected++;
        }
        break;
      }

      case 'ADD_TO_ACTIVITY': {
        for (const memberId of input.memberIds) {
          await prisma.activityParticipant.upsert({
            where: { memberId_activityId: { memberId, activityId: input.activityId } },
            update: { role: input.role },
            create: { memberId, activityId: input.activityId, role: input.role },
          });
          affected++;
        }
        break;
      }

      case 'ASSIGN_SKILL': {
        for (const memberId of input.memberIds) {
          await prisma.memberSkill.upsert({
            where: { memberId_skillId: { memberId, skillId: input.skillId } },
            update: {},
            create: {
              memberId,
              skillId: input.skillId,
              achievedDate: new Date(`${input.achievedDate}T00:00:00Z`),
              confirmedBy: input.confirmedBy || null,
            },
          });
          affected++;
        }
        break;
      }

      case 'MARK_FEE_PAID': {
        for (const memberId of input.memberIds) {
          await prisma.membershipFee.upsert({
            where: { memberId_year: { memberId, year: input.year } },
            update: {
              amount: input.amount,
              paidAmount: input.amount,
              status: 'PAID',
              paymentDate: new Date(`${input.paymentDate}T00:00:00Z`),
              paymentMethod: input.paymentMethod,
            },
            create: {
              memberId,
              year: input.year,
              amount: input.amount,
              paidAmount: input.amount,
              status: 'PAID',
              paymentDate: new Date(`${input.paymentDate}T00:00:00Z`),
              paymentMethod: input.paymentMethod,
            },
          });
          affected++;
        }
        break;
      }
    }

    await logAudit({
      userId: request.user.id,
      action: 'BULK',
      entityType: 'Member',
      newValues: { action: input.action, count: affected },
    });

    return reply.send({ ok: true, affected });
  });
}
