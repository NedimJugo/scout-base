import { Injectable, computed, signal } from '@angular/core';
import type { UserRole } from '@scout-base/shared';
import { apiRequest } from './api';

export interface SessionUser {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  role: UserRole;
  unitId: string | null;
  unitName: string | null;
}

@Injectable({ providedIn: 'root' })
export class AuthService {
  readonly user = signal<SessionUser | null>(null);
  readonly loading = signal(true);

  /** Resolves once the existing session (cookie) has been checked. */
  readonly ready: Promise<void>;

  readonly role = computed(() => this.user()?.role);
  readonly isAdmin = computed(() => this.role() === 'ADMIN');
  readonly isTroopLeaderOrAdmin = computed(
    () => this.role() === 'ADMIN' || this.role() === 'TROOP_LEADER'
  );
  readonly canEdit = computed(
    () => this.role() === 'ADMIN' || this.role() === 'TROOP_LEADER' || this.role() === 'UNIT_LEADER'
  );
  readonly canViewContacts = computed(() => this.role() !== 'READ_ONLY');

  constructor() {
    this.ready = apiRequest<{ user: SessionUser }>('/auth/me')
      .then((res) => this.user.set(res.user))
      .catch(() => this.user.set(null))
      .finally(() => this.loading.set(false));
  }

  async login(email: string, password: string): Promise<void> {
    const res = await apiRequest<{ user: SessionUser }>('/auth/login', {
      method: 'POST',
      body: { email, password },
    });
    this.user.set(res.user);
  }

  async logout(): Promise<void> {
    await apiRequest('/auth/logout', { method: 'POST' });
    this.user.set(null);
  }
}
