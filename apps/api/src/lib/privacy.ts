import type { AuthUser } from './auth.js';
import { AppError } from './errors.js';

/**
 * Only ADMIN, TROOP_LEADER, and UNIT_LEADER may view sensitive personal & guardian contact data.
 * READ_ONLY role sees member directory without phone/email/address/guardian contact details.
 */
export function canViewContacts(user: AuthUser): boolean {
  return user.role !== 'READ_ONLY';
}

export function canEditMembers(user: AuthUser): boolean {
  return user.role === 'ADMIN' || user.role === 'TROOP_LEADER' || user.role === 'UNIT_LEADER';
}

export function canManageCatalogs(user: AuthUser): boolean {
  return user.role === 'ADMIN';
}

export function canManageUsers(user: AuthUser): boolean {
  return user.role === 'ADMIN';
}

/**
 * Enforces that UNIT_LEADER can only access/modify members belonging to their assigned unit.
 */
export function assertUnitAccess(user: AuthUser, memberUnitId: string | null | undefined): void {
  if (user.role === 'UNIT_LEADER') {
    if (!user.unitId || memberUnitId !== user.unitId) {
      throw new AppError(
        403,
        'Vođa voda može pregledati i uređivati samo članove svog voda.',
        'UNIT_SCOPE_FORBIDDEN'
      );
    }
  }
}

export function getUnitScopeFilter(user: AuthUser): { currentUnitId?: string } {
  if (user.role === 'UNIT_LEADER' && user.unitId) {
    return { currentUnitId: user.unitId };
  }
  return {};
}
