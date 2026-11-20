import type { FastifyInstance } from 'fastify';
import {
  formatAgeBs,
  getCategoryForDob,
  getUpcomingBirthday,
  getUpcomingCategoryTransition,
  toIsoDate,
} from '@scout-base/shared';
import { authenticate } from '../lib/auth.js';
import { getUnitScopeFilter } from '../lib/privacy.js';
import { prisma } from '../lib/prisma.js';
import { getPredefinedReports } from '../services/report-engine.service.js';

export async function dashboardRoutes(app: FastifyInstance): Promise<void> {
  app.addHook('preHandler', authenticate);

  app.get('/dashboard', async (request, reply) => {
    const unitScope = getUnitScopeFilter(request.user);
    const currentYear = new Date().getUTCFullYear();
    const sixMonthsAgo = new Date();
    sixMonthsAgo.setUTCMonth(sixMonthsAgo.getUTCMonth() - 6);

    const [members, units, recentActivities, feesThisYear] = await Promise.all([
      prisma.member.findMany({
        where: { deletedAt: null, ...unitScope },
        include: {
          currentUnit: true,
          participations: {
            include: { activity: { select: { startDate: true } } },
          },
        },
      }),
      prisma.unit.findMany({ orderBy: { minAge: 'asc' } }),
      prisma.activity.findMany({
        take: 6,
        orderBy: { startDate: 'desc' },
        include: {
          activityType: true,
          _count: { select: { participants: true } },
        },
      }),
      prisma.membershipFee.findMany({
        where: { year: currentYear, member: { deletedAt: null, ...unitScope } },
        include: { member: { select: { id: true, firstName: true, lastName: true, currentUnit: true } } },
      }),
    ]);

    const activeMembers = members.filter((m) => m.active);
    const inactiveMembers = members.filter((m) => !m.active);

    // Distribution by unit
    const unitCounts = new Map<string, { id: string | null; name: string; color: string; icon: string; count: number }>();
    for (const u of units) {
      unitCounts.set(u.id, { id: u.id, name: u.name, color: u.color, icon: u.icon, count: 0 });
    }
    unitCounts.set('none', { id: null, name: 'Bez voda (Brđani)', color: '#6B7F4E', icon: 'compass', count: 0 });

    const categoryMap = new Map<string, { code: string; label: string; count: number }>();

    const birthdaysThisWeek: Array<{
      id: string;
      fullName: string;
      unitName: string | null;
      birthdayDate: string;
      daysUntil: number;
      turningAge: number;
    }> = [];

    const upcomingTransitions: Array<{
      id: string;
      fullName: string;
      currentCategory: string;
      nextCategory: string;
      nextDefaultUnit: string | null;
      transitionDate: string;
      daysUntil: number;
    }> = [];

    const inactiveSixMonths: Array<{
      id: string;
      fullName: string;
      unitName: string | null;
      lastActivityDate: string | null;
    }> = [];

    for (const m of activeMembers) {
      const uKey = m.currentUnitId ?? 'none';
      const uEntry = unitCounts.get(uKey);
      if (uEntry) uEntry.count += 1;

      const cat = getCategoryForDob(m.dateOfBirth);
      const cEntry = categoryMap.get(cat.code) ?? { code: cat.code, label: cat.label, count: 0 };
      cEntry.count += 1;
      categoryMap.set(cat.code, cEntry);

      const bday = getUpcomingBirthday(m.dateOfBirth, 7);
      if (bday) {
        birthdaysThisWeek.push({
          id: m.id,
          fullName: `${m.firstName} ${m.lastName}`,
          unitName: m.currentUnit?.name ?? null,
          ...bday,
        });
      }

      const transition = getUpcomingCategoryTransition(m.dateOfBirth, 90);
      if (transition) {
        upcomingTransitions.push({
          id: m.id,
          fullName: `${m.firstName} ${m.lastName}`,
          currentCategory: transition.currentCategory.label,
          nextCategory: transition.nextCategory.label,
          nextDefaultUnit: transition.nextCategory.defaultUnitName,
          transitionDate: transition.transitionDate,
          daysUntil: transition.daysUntil,
        });
      }

      // Check activity within last 6 months
      const latestActDate = m.participations
        .map((p) => p.activity.startDate)
        .sort((a, b) => b.getTime() - a.getTime())[0];

      if (!latestActDate || latestActDate < sixMonthsAgo) {
        inactiveSixMonths.push({
          id: m.id,
          fullName: `${m.firstName} ${m.lastName}`,
          unitName: m.currentUnit?.name ?? null,
          lastActivityDate: toIsoDate(latestActDate),
        });
      }
    }

    birthdaysThisWeek.sort((a, b) => a.daysUntil - b.daysUntil);
    upcomingTransitions.sort((a, b) => a.daysUntil - b.daysUntil);

    const paidFeeMemberIds = new Set(
      feesThisYear.filter((f) => f.status === 'PAID').map((f) => f.memberId)
    );
    const unpaidActiveMembers = activeMembers
      .filter((m) => !paidFeeMemberIds.has(m.id))
      .map((m) => {
        const fee = feesThisYear.find((f) => f.memberId === m.id);
        return {
          id: m.id,
          fullName: `${m.firstName} ${m.lastName}`,
          unitName: m.currentUnit?.name ?? null,
          status: fee?.status ?? 'UNPAID',
          amount: fee ? Number(fee.amount) : null,
          paidAmount: fee ? Number(fee.paidAmount) : 0,
        };
      });

    const totalCollectedThisYear = feesThisYear.reduce((sum, f) => sum + Number(f.paidAmount), 0);

    return reply.send({
      kpis: {
        activeMembers: activeMembers.length,
        inactiveMembers: inactiveMembers.length,
        totalMembers: members.length,
        activitiesCount: recentActivities.length,
        unpaidFeesCount: unpaidActiveMembers.length,
        totalCollectedThisYear,
        currentYear,
      },
      byUnit: Array.from(unitCounts.values()),
      byCategory: Array.from(categoryMap.values()),
      recentActivities: recentActivities.map((a) => ({
        id: a.id,
        name: a.name,
        typeName: a.activityType.name,
        typeColor: a.activityType.color,
        startDate: toIsoDate(a.startDate),
        endDate: toIsoDate(a.endDate),
        location: a.location,
        participantCount: a._count.participants,
      })),
      birthdaysThisWeek,
      upcomingTransitions: upcomingTransitions.slice(0, 12),
      unpaidFees: unpaidActiveMembers.slice(0, 12),
      inactiveSixMonths: inactiveSixMonths.slice(0, 15),
      inactiveSixMonthsTotal: inactiveSixMonths.length,
    });
  });

  // Global Quick Search (Ctrl+K)
  app.get('/search', async (request, reply) => {
    const q = String((request.query as { q?: string }).q ?? '').trim();
    if (q.length < 2) {
      return reply.send({ members: [], activities: [], reports: [] });
    }

    const unitScope = getUnitScopeFilter(request.user);

    const [members, activities] = await Promise.all([
      prisma.member.findMany({
        where: {
          deletedAt: null,
          ...unitScope,
          OR: [
            { firstName: { contains: q, mode: 'insensitive' } },
            { lastName: { contains: q, mode: 'insensitive' } },
            { nickname: { contains: q, mode: 'insensitive' } },
          ],
        },
        include: { currentUnit: true },
        take: 8,
        orderBy: [{ active: 'desc' }, { lastName: 'asc' }],
      }),
      prisma.activity.findMany({
        where: {
          OR: [
            { name: { contains: q, mode: 'insensitive' } },
            { location: { contains: q, mode: 'insensitive' } },
          ],
        },
        include: { activityType: true },
        take: 6,
        orderBy: { startDate: 'desc' },
      }),
    ]);

    const lowerQ = q.toLowerCase();
    const reports = getPredefinedReports()
      .filter(
        (r) =>
          r.name.toLowerCase().includes(lowerQ) ||
          r.description.toLowerCase().includes(lowerQ)
      )
      .slice(0, 5)
      .map((r) => ({ id: r.id, name: r.name, category: r.category }));

    return reply.send({
      members: members.map((m) => ({
        id: m.id,
        fullName: `${m.firstName} ${m.lastName}`,
        nickname: m.nickname,
        unitName: m.currentUnit?.name ?? null,
        unitColor: m.currentUnit?.color ?? null,
        ageText: formatAgeBs(m.dateOfBirth),
        active: m.active,
      })),
      activities: activities.map((a) => ({
        id: a.id,
        name: a.name,
        typeName: a.activityType.name,
        startDate: toIsoDate(a.startDate),
      })),
      reports,
    });
  });
}
