import type { FastifyInstance } from 'fastify';
import { toIsoDate, upsertMembershipFeeSchema } from '@scout-base/shared';
import { logAudit } from '../lib/audit.js';
import { authenticate } from '../lib/auth.js';
import { AppError } from '../lib/errors.js';
import { assertUnitAccess, canEditMembers, getUnitScopeFilter } from '../lib/privacy.js';
import { prisma } from '../lib/prisma.js';

export async function feeRoutes(app: FastifyInstance): Promise<void> {
  app.addHook('preHandler', authenticate);

  // Yearly overview: every active member (or member with fee record in that year)
  app.get('/', async (request, reply) => {
    const query = request.query as { year?: string; unitId?: string; status?: string };
    const year = query.year ? Number(query.year) : new Date().getUTCFullYear();
    const unitScope = getUnitScopeFilter(request.user);

    const members = await prisma.member.findMany({
      where: {
        deletedAt: null,
        ...unitScope,
        ...(query.unitId && request.user.role !== 'UNIT_LEADER'
          ? { currentUnitId: query.unitId === 'NONE' ? null : query.unitId }
          : {}),
        OR: [{ active: true }, { fees: { some: { year } } }],
      },
      include: {
        currentUnit: true,
        fees: { where: { year } },
      },
      orderBy: [{ lastName: 'asc' }, { firstName: 'asc' }],
    });

    let rows = members.map((m) => {
      const fee = m.fees[0];
      return {
        memberId: m.id,
        fullName: `${m.firstName} ${m.lastName}`,
        active: m.active,
        unit: m.currentUnit,
        feeId: fee?.id ?? null,
        year,
        amount: fee ? Number(fee.amount) : 30,
        paidAmount: fee ? Number(fee.paidAmount) : 0,
        status: fee?.status ?? 'UNPAID',
        paymentDate: toIsoDate(fee?.paymentDate),
        paymentMethod: fee?.paymentMethod ?? null,
        notes: fee?.notes ?? null,
      };
    });

    if (query.status && ['PAID', 'PARTIAL', 'UNPAID'].includes(query.status)) {
      rows = rows.filter((r) => r.status === query.status);
    }

    const summary = {
      year,
      totalMembers: rows.length,
      paidCount: rows.filter((r) => r.status === 'PAID').length,
      partialCount: rows.filter((r) => r.status === 'PARTIAL').length,
      unpaidCount: rows.filter((r) => r.status === 'UNPAID').length,
      totalExpected: rows.reduce((s, r) => s + r.amount, 0),
      totalCollected: rows.reduce((s, r) => s + r.paidAmount, 0),
    };

    return reply.send({ summary, items: rows });
  });

  // Upsert membership fee for a member + year
  app.post('/', async (request, reply) => {
    if (!canEditMembers(request.user)) {
      throw new AppError(403, 'Nemate ovlaštenje za evidenciju članarine.', 'FORBIDDEN');
    }
    const input = upsertMembershipFeeSchema.parse(request.body);
    const member = await prisma.member.findUnique({ where: { id: input.memberId } });
    if (!member) throw new AppError(404, 'Član nije pronađen.', 'NOT_FOUND');
    assertUnitAccess(request.user, member.currentUnitId);

    const effectivePaid =
      input.status === 'PAID'
        ? input.amount
        : input.status === 'UNPAID'
          ? 0
          : input.paidAmount;

    const record = await prisma.membershipFee.upsert({
      where: { memberId_year: { memberId: input.memberId, year: input.year } },
      update: {
        amount: input.amount,
        paidAmount: effectivePaid,
        status: input.status,
        paymentDate: input.paymentDate ? new Date(`${input.paymentDate}T00:00:00Z`) : null,
        paymentMethod: input.paymentMethod ?? null,
        notes: input.notes || null,
      },
      create: {
        memberId: input.memberId,
        year: input.year,
        amount: input.amount,
        paidAmount: effectivePaid,
        status: input.status,
        paymentDate: input.paymentDate ? new Date(`${input.paymentDate}T00:00:00Z`) : null,
        paymentMethod: input.paymentMethod ?? null,
        notes: input.notes || null,
      },
    });

    await logAudit({
      userId: request.user.id,
      action: 'UPDATE',
      entityType: 'MembershipFee',
      entityId: record.id,
      newValues: {
        member: `${member.firstName} ${member.lastName}`,
        year: input.year,
        status: input.status,
        paidAmount: effectivePaid,
      },
    });

    return reply.send({ fee: record });
  });
}
