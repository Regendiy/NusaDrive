import type { UserRole } from '../types';

export const PRIVILEGED_OWNER_EMAILS = ['rizkymsur@gmail.com'] as const;
export const CUSTOMER_ONLY_EMAILS = ['zikradesta@gmail.com'] as const;

const PRIVILEGED_SET = new Set<string>(PRIVILEGED_OWNER_EMAILS);
const CUSTOMER_LOCKED_SET = new Set<string>(CUSTOMER_ONLY_EMAILS);

export function normalizeAccountEmail(email?: string | null): string {
  return (email || '').trim().toLowerCase();
}

export function isPrivilegedOwnerEmail(email?: string | null): boolean {
  return PRIVILEGED_SET.has(normalizeAccountEmail(email));
}

export function isCustomerOnlyEmail(email?: string | null): boolean {
  const normalized = normalizeAccountEmail(email);
  if (!normalized) return true;
  if (CUSTOMER_LOCKED_SET.has(normalized)) return true;
  return !isPrivilegedOwnerEmail(normalized);
}

/**
 * Resolves the authoritative role for an authenticated user based on their Google email.
 * - `rizkymsur@gmail.com` defaults to `'owner'` and retains privileged access across Owner & Admin.
 * - `zikradesta@gmail.com` and any non-privileged Google account are strictly locked to `'customer'`.
 */
export function resolveEffectiveRoleForEmail(
  email?: string | null,
  currentStoredRole?: string | null
): UserRole {
  const normalized = normalizeAccountEmail(email);
  if (!isPrivilegedOwnerEmail(normalized)) {
    return 'customer';
  }
  if (currentStoredRole === 'admin' || currentStoredRole === 'owner' || currentStoredRole === 'customer') {
    return currentStoredRole;
  }
  return 'owner';
}

export function resolveDefaultRoleForEmail(email?: string | null): UserRole {
  return isPrivilegedOwnerEmail(email) ? 'owner' : 'customer';
}

export function canSwitchAccountRole(
  email?: string | null,
  requestedRole?: string | null
): boolean {
  if (requestedRole !== 'admin' && requestedRole !== 'owner' && requestedRole !== 'customer') {
    return false;
  }
  if (!isPrivilegedOwnerEmail(email)) {
    return false;
  }
  return true;
}

export function canAccessOwnerPortal(
  user?: { email?: string | null; role?: string | null } | null
): boolean {
  if (!user) return false;
  if (isCustomerOnlyEmail(user.email)) return false;
  return isPrivilegedOwnerEmail(user.email) || user.role === 'owner' || user.role === 'admin';
}

export function canAccessAdminPortal(
  user?: { email?: string | null; role?: string | null } | null
): boolean {
  if (!user) return false;
  if (isCustomerOnlyEmail(user.email)) return false;
  return isPrivilegedOwnerEmail(user.email) || user.role === 'admin';
}

export function isOwnerOrAdminPrivileged(
  user?: { email?: string | null; role?: string | null } | null
): boolean {
  return canAccessOwnerPortal(user) || canAccessAdminPortal(user);
}
