import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canAccessAdminPortal,
  canAccessOwnerPortal,
  canSwitchAccountRole,
  isCustomerOnlyEmail,
  isPrivilegedOwnerEmail,
  resolveDefaultRoleForEmail,
  resolveEffectiveRoleForEmail,
} from './accessControl';

test('zikradesta@gmail.com is strictly customer-only and blocked from owner/admin access', () => {
  const email = 'zikradesta@gmail.com';
  assert.equal(isPrivilegedOwnerEmail(email), false);
  assert.equal(isCustomerOnlyEmail(email), true);
  assert.equal(resolveDefaultRoleForEmail(email), 'customer');
  assert.equal(resolveEffectiveRoleForEmail(email, 'admin'), 'customer');
  assert.equal(resolveEffectiveRoleForEmail(email, 'owner'), 'customer');

  assert.equal(canSwitchAccountRole(email, 'owner'), false);
  assert.equal(canSwitchAccountRole(email, 'admin'), false);
  assert.equal(canSwitchAccountRole(email, 'customer'), false);

  assert.equal(canAccessOwnerPortal({ email, role: 'customer' }), false);
  assert.equal(canAccessAdminPortal({ email, role: 'customer' }), false);
  // Even if tampered role string is passed in memory, email gate enforces customer-only
  assert.equal(canAccessOwnerPortal({ email, role: 'owner' }), false);
  assert.equal(canAccessAdminPortal({ email, role: 'admin' }), false);
});

test('random non-privileged gmail accounts are also customer-only', () => {
  const email = 'pelanggan.batam@gmail.com';
  assert.equal(isCustomerOnlyEmail(email), true);
  assert.equal(resolveEffectiveRoleForEmail(email, 'admin'), 'customer');
  assert.equal(canSwitchAccountRole(email, 'admin'), false);
  assert.equal(canAccessOwnerPortal({ email, role: 'customer' }), false);
  assert.equal(canAccessAdminPortal({ email, role: 'customer' }), false);
});

test('rizkymsur@gmail.com defaults to owner and has full owner and admin portal access', () => {
  const email = 'RizkyMsur@gmail.com ';
  assert.equal(isPrivilegedOwnerEmail(email), true);
  assert.equal(isCustomerOnlyEmail(email), false);
  assert.equal(resolveDefaultRoleForEmail(email), 'owner');
  assert.equal(resolveEffectiveRoleForEmail(email, null), 'owner');
  assert.equal(resolveEffectiveRoleForEmail(email, 'owner'), 'owner');

  assert.equal(canSwitchAccountRole(email, 'owner'), true);
  assert.equal(canSwitchAccountRole(email, 'admin'), true);
  assert.equal(canSwitchAccountRole(email, 'customer'), true);

  assert.equal(canAccessOwnerPortal({ email, role: 'owner' }), true);
  assert.equal(canAccessAdminPortal({ email, role: 'owner' }), true);
  assert.equal(canAccessOwnerPortal({ email, role: 'customer' }), true);
  assert.equal(canAccessAdminPortal({ email, role: 'customer' }), true);
});
