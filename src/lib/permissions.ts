import type { ModuleKey, PermissionAction, RoleKey } from '../types/models';

export interface RoleMeta {
  key: RoleKey;
  label: string;
  description: string;
  personaName: string;
  personaEmail: string;
}

export const ROLE_META: Record<RoleKey, RoleMeta> = {
  owner: {
    key: 'owner',
    label: 'Owner / Admin',
    description: 'Full access across knowledge, reception, bookings, rules, reports, and settings.',
    personaName: 'Aravind Natarajan',
    personaEmail: 'aravind.n@kaveriwellness.demo',
  },
  operations_manager: {
    key: 'operations_manager',
    label: 'Operations Manager',
    description: 'Manages appointments, rules, escalations, reports, and staff assignments.',
    personaName: 'Divya Subramanian',
    personaEmail: 'divya.s@kaveriwellness.demo',
  },
  supervisor: {
    key: 'supervisor',
    label: 'Supervisor',
    description: 'Reviews escalations, approves knowledge updates, and monitors analytics.',
    personaName: 'Senthil Murugan',
    personaEmail: 'senthil.m@kaveriwellness.demo',
  },
  receptionist: {
    key: 'receptionist',
    label: 'Receptionist',
    description: 'Handles simulated reception inbox, enquiries, and appointment booking.',
    personaName: 'Priya Dharshini',
    personaEmail: 'priya.d@kaveriwellness.demo',
  },
};

export const PERMISSIONS_MATRIX: Record<
  RoleKey,
  Record<ModuleKey, PermissionAction[]>
> = {
  owner: {
    dashboard: ['view', 'export'],
    knowledge: ['view', 'create', 'edit', 'approve', 'archive', 'export'],
    reception: ['view', 'create', 'edit', 'approve', 'archive', 'export'],
    enquiries: ['view', 'create', 'edit', 'approve', 'archive', 'export'],
    appointments: ['view', 'create', 'edit', 'approve', 'archive', 'export'],
    escalations: ['view', 'create', 'edit', 'approve', 'archive', 'export'],
    rules: ['view', 'create', 'edit', 'approve', 'archive', 'export'],
    reports: ['view', 'export'],
    settings: ['view', 'edit', 'archive', 'export'],
  },
  operations_manager: {
    dashboard: ['view', 'export'],
    knowledge: ['view', 'create', 'edit', 'approve', 'export'],
    reception: ['view', 'create', 'edit', 'export'],
    enquiries: ['view', 'create', 'edit', 'approve', 'archive', 'export'],
    appointments: ['view', 'create', 'edit', 'approve', 'archive', 'export'],
    escalations: ['view', 'create', 'edit', 'approve', 'export'],
    rules: ['view', 'create', 'edit', 'export'],
    reports: ['view', 'export'],
    settings: ['view', 'edit'],
  },
  supervisor: {
    dashboard: ['view', 'export'],
    knowledge: ['view', 'create', 'edit', 'approve', 'export'],
    reception: ['view', 'create', 'edit', 'approve', 'export'],
    enquiries: ['view', 'edit', 'approve', 'export'],
    appointments: ['view', 'edit', 'approve', 'export'],
    escalations: ['view', 'create', 'edit', 'approve', 'export'],
    rules: ['view', 'export'],
    reports: ['view', 'export'],
    settings: ['view'],
  },
  receptionist: {
    dashboard: ['view'],
    knowledge: ['view'],
    reception: ['view', 'create', 'edit'],
    enquiries: ['view', 'create', 'edit'],
    appointments: ['view', 'create', 'edit'],
    escalations: ['view', 'create'],
    rules: ['view'],
    reports: ['view'],
    settings: ['view'],
  },
};

export function hasPermission(
  role: RoleKey,
  module: ModuleKey,
  action: PermissionAction,
): boolean {
  const allowed = PERMISSIONS_MATRIX[role]?.[module] ?? [];
  return allowed.includes(action);
}
