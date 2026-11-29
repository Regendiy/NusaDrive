import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {
  evaluatePasswordStrength,
  hashStaticPassword,
  isStaticHostingHostname,
  isStaticSessionToken,
  loginStaticAccount,
  registerStaticCustomer,
  sha256Hex,
  shouldUseStaticAuthFallback,
  verifyStaticPassword,
  type StorageLike,
} from './staticAuth';

function createMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
  };
}

test('sha256Hex matches Node crypto SHA-256 output exactly', () => {
  const inputs = ['', 'nusadrive-batam', '069fb09a4be86ca0e6b5db0d24d821e3:Zikra12345'];
  for (const input of inputs) {
    const expected = crypto.createHash('sha256').update(input).digest('hex');
    assert.equal(sha256Hex(input), expected);
  }
});

test('static built-in accounts authenticate Zikra and Rizky accurately without plaintext storage', () => {
  const storage = createMemoryStorage();
  const zikra = loginStaticAccount({ username: 'Zikra', password: 'Zikra12345', storage });
  assert.equal(zikra.ok, true);
  if (zikra.ok) {
    assert.equal(zikra.user.role, 'customer');
    assert.equal(zikra.user.username, 'Zikra');
    assert.equal(isStaticSessionToken(zikra.token), true);
  }

  const rizky = loginStaticAccount({ username: 'rizky', password: 'Rizkyhebat123', storage });
  assert.equal(rizky.ok, true);
  if (rizky.ok) {
    assert.equal(rizky.user.role, 'owner');
    assert.equal(rizky.user.username, 'Rizky');
  }

  const invalid = loginStaticAccount({ username: 'Rizky', password: 'WrongPassword', storage });
  assert.equal(invalid.ok, false);
});

test('registerStaticCustomer registers without requiring email or KTP and prevents reserved/duplicate usernames', () => {
  const storage = createMemoryStorage();

  const reserved = registerStaticCustomer({
    name: 'Rizky Tiruan',
    username: 'Rizky',
    password: 'Password123',
    confirmPassword: 'Password123',
    storage,
  });
  assert.equal(reserved.ok, false);

  const mismatch = registerStaticCustomer({
    name: 'Andi Batam',
    username: 'andi_batam',
    password: 'Password123',
    confirmPassword: 'Password999',
    storage,
  });
  assert.equal(mismatch.ok, false);

  const created = registerStaticCustomer({
    name: 'Andi Batam',
    username: 'andi_batam',
    password: 'Password123',
    confirmPassword: 'Password123',
    phone: '081277001234',
    storage,
  });
  assert.equal(created.ok, true);
  if (created.ok) {
    assert.equal(created.user.role, 'customer');
    assert.equal(created.user.username, 'andi_batam');
    assert.equal(created.user.phone, '6281277001234');
  }

  const duplicate = registerStaticCustomer({
    name: 'Andi Kedua',
    username: 'ANDI_BATAM',
    password: 'Password123',
    confirmPassword: 'Password123',
    storage,
  });
  assert.equal(duplicate.ok, false);

  const loggedIn = loginStaticAccount({
    username: 'andi_batam',
    password: 'Password123',
    storage,
  });
  assert.equal(loggedIn.ok, true);
});

test('hashStaticPassword and shouldUseStaticAuthFallback behave deterministically', () => {
  const h = hashStaticPassword('Batam2026');
  assert.equal(verifyStaticPassword('Batam2026', h), true);
  assert.equal(verifyStaticPassword('Wrong', h), false);

  assert.equal(isStaticHostingHostname('regendiy.github.io'), true);
  assert.equal(isStaticHostingHostname('localhost'), false);

  assert.equal(
    shouldUseStaticAuthFallback({ hostname: 'regendiy.github.io', status: 200, contentType: 'application/json' }),
    true
  );
  assert.equal(
    shouldUseStaticAuthFallback({ hostname: 'localhost', status: 404, contentType: 'text/html' }),
    true
  );
  assert.equal(
    shouldUseStaticAuthFallback({ hostname: 'localhost', status: 401, contentType: 'application/json' }),
    false
  );
});

test('evaluatePasswordStrength scores passwords cleanly', () => {
  assert.equal(evaluatePasswordStrength('').score, 0);
  assert.equal(evaluatePasswordStrength('abc').score, 1);
  assert.equal(evaluatePasswordStrength('abcdef').score, 2);
  assert.equal(evaluatePasswordStrength('abc123').score, 3);
  assert.equal(evaluatePasswordStrength('BatamDrive99').score, 4);
});
