import type { Prisma } from '@prisma/client';
import { prisma } from './prisma.js';

export type AuditAction = 'CREATE' | 'UPDATE' | 'DELETE' | 'RESTORE' | 'IMPORT' | 'BULK';

export async function logAudit(params: {
  userId?: string | null;
  action: AuditAction;
  entityType: string;
  entityId?: string | null;
  oldValues?: unknown;
  newValues?: unknown;
}): Promise<void> {
  try {
    await prisma.auditLog.create({
      data: {
        userId: params.userId ?? null,
        action: params.action,
        entityType: params.entityType,
        entityId: params.entityId ?? null,
        oldValues:
          params.oldValues !== undefined
            ? (JSON.parse(JSON.stringify(params.oldValues)) as Prisma.InputJsonValue)
            : undefined,
        newValues:
          params.newValues !== undefined
            ? (JSON.parse(JSON.stringify(params.newValues)) as Prisma.InputJsonValue)
            : undefined,
      },
    });
  } catch (err) {
    // Audit failure should never silently crash a user request, log to stderr
    console.error('Audit log error:', err);
  }
}
