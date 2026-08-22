import { apiRequest } from './api';
import { injectQuery } from './query';

export interface CatalogUnit {
  id: string;
  name: string;
  minAge: number;
  maxAge: number;
  color: string;
  icon: string;
  leaderId: string | null;
  leader?: { id: string; firstName: string; lastName: string } | null;
  _count?: { currentMembers: number };
}

export interface CatalogRole {
  id: string;
  name: string;
  description: string | null;
  isUniqueActive: boolean;
}

export interface CatalogSkill {
  id: string;
  name: string;
  category: string | null;
  description: string | null;
  icon: string;
  color: string;
}

export interface CatalogProgressionLevel {
  id: string;
  name: string;
  order: number;
  category: string | null;
  color: string;
  description: string | null;
}

export interface CatalogAward {
  id: string;
  name: string;
  description: string | null;
  color: string;
}

export interface CatalogActivityType {
  id: string;
  name: string;
  color: string;
  icon: string;
}

export interface AllCatalogsResponse {
  units: CatalogUnit[];
  roles: CatalogRole[];
  skills: CatalogSkill[];
  progressionLevels: CatalogProgressionLevel[];
  awards: CatalogAward[];
  activityTypes: CatalogActivityType[];
}

export const CATALOGS_KEY = ['catalogs', 'all'] as const;

export function injectCatalogs() {
  return injectQuery(() => ({
    key: CATALOGS_KEY,
    fn: () => apiRequest<AllCatalogsResponse>('/catalogs/all'),
    staleTime: 60_000,
  }));
}

export interface SelectOption {
  value: string;
  label: string;
}

export function labelOptions(labels: Record<string, string>): SelectOption[] {
  return Object.entries(labels).map(([value, label]) => ({ value, label }));
}
