import test from 'node:test';
import assert from 'node:assert/strict';
import {
  findBuiltInAccount,
  hashPassword,
  signSessionToken,
  validateRegistrationInput,
  verifyPassword,
  verifySessionToken,
} from './localAuth';

test('authenticates Zikra as customer with exact password and rejects invalid password', () => {
  const account = findBuiltInAccount('Zikra');
  assert.ok(account);
  assert.equal(account.role, 'customer');
  assert.equal(account.email, 'zikradesta@gmail.com');
  assert.equal(verifyPassword('Zikra12345', account.passwordHash), true);
  assert.equal(verifyPassword('zikra12345', account.passwordHash), false);
  assert.equal(verifyPassword('wrongpass', account.passwordHash), false);
});

test('authenticates Rizky as owner with exact password and rejects invalid password', () => {
  const account = findBuiltInAccount('rizky');
  assert.ok(account);
  assert.equal(account.role, 'owner');
  assert.equal(account.email, 'rizkymsur@gmail.com');
  assert.equal(verifyPassword('Rizkyhebat123', account.passwordHash), true);
  assert.equal(verifyPassword('Rizkyhebat', account.passwordHash), false);
});

test('hashPassword produces unique salted scrypt digests that verify cleanly', () => {
  const h1 = hashPassword('BatamDrive99');
  const h2 = hashPassword('BatamDrive99');
  assert.notEqual(h1, h2);
  assert.equal(verifyPassword('BatamDrive99', h1), true);
  assert.equal(verifyPassword('BatamDrive99', h2), true);
  assert.equal(verifyPassword('WrongPass', h1), false);
});

test('signSessionToken and verifySessionToken reject tampering and expiration', () => {
  const now = 1_700_000_000_000;
  const token = signSessionToken(
    {
      uid: 'uid-1',
      email: 'rizkymsur@gmail.com',
      name: 'Rizky',
      username: 'Rizky',
      role: 'owner',
    },
    3600,
    now
  );

  const verified = verifySessionToken(token, now + 1000);
  assert.ok(verified);
  assert.equal(verified.uid, 'uid-1');
  assert.equal(verified.role, 'owner');

  const expired = verifySessionToken(token, now + 3700_000);
  assert.equal(expired, null);

  const [payload, sig] = token.split('.');
  const tamperedPayload = Buffer.from(
    JSON.stringify({ ...verified, role: 'admin', uid: 'hijack' }),
    'utf8'
  ).toString('base64url');
  assert.equal(verifySessionToken(`${tamperedPayload}.${sig}`, now + 1000), null);
  assert.equal(verifySessionToken(`${payload}.invalidsig`, now + 1000), null);
});

test('validateRegistrationInput rejects reserved usernames and short passwords', () => {
  const reserved = validateRegistrationInput({
    name: 'Test',
    username: 'Rizky',
    email: 'test@example.com',
    password: 'Password123',
  });
  assert.equal(reserved.valid, false);

  const shortPass = validateRegistrationInput({
    name: 'Budi',
    username: 'budi_batam',
    email: 'budi@example.com',
    password: '123',
  });
  assert.equal(shortPass.valid, false);

  const valid = validateRegistrationInput({
    name: 'Budi Santoso',
    username: 'budi_batam',
    email: 'budi@example.com',
    password: 'Password123',
  });
  assert.equal(valid.valid, true);
  assert.equal(valid.cleanUsername, 'budi_batam');
});
