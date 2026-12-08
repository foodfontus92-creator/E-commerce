import type { Role } from '../types/api';

export function canPurchaseWithRole(role: Role | undefined | null): boolean {
  return !role || role === 'ROLE_CUSTOMER';
}

export function isStaffRole(role: Role | undefined | null): boolean {
  return role === 'ROLE_ADMIN' || role === 'ROLE_OPERATOR' || role === 'ROLE_SUPER_ADMIN';
}

export function isStoreAdmin(role: Role | undefined | null): boolean {
  return role === 'ROLE_ADMIN';
}

export function isOperator(role: Role | undefined | null): boolean {
  return role === 'ROLE_OPERATOR';
}

export function isSuperAdmin(role: Role | undefined | null): boolean {
  return role === 'ROLE_SUPER_ADMIN';
}

export function getRoleLabel(role: Role | undefined | null): string {
  switch (role) {
    case 'ROLE_SUPER_ADMIN':
      return 'SuperAdmin SaaS';
    case 'ROLE_ADMIN':
      return 'Administrador';
    case 'ROLE_OPERATOR':
      return 'Operador Despacho';
    case 'ROLE_CUSTOMER':
      return 'Cliente';
    default:
      return 'Visitante';
  }
}

export function getDefaultRouteForRole(role: Role | undefined | null): string {
  switch (role) {
    case 'ROLE_SUPER_ADMIN':
      return '/superadmin';
    case 'ROLE_ADMIN':
    case 'ROLE_OPERATOR':
      return '/admin';
    case 'ROLE_CUSTOMER':
      return '/account';
    default:
      return '/catalogo';
  }
}
