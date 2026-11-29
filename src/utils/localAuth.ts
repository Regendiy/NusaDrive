import crypto from 'node:crypto';
import type { UserRole } from '../types.ts';

export interface SessionTokenPayload {
  uid: string;
  email: string;
  name: string;
  username: string;
  role: UserRole;
  iat: number;
  exp: number;
}

export interface BuiltInAccountConfig {
  username: string;
  displayName: string;
  email: string;
  role: UserRole;
  fallbackUid: string;
  passwordHash: string;
}

// In-memory CSPRNG fallback signing secret if AUTH_TOKEN_SECRET env var is unset
const EPHEMERAL_SESSION_SECRET = crypto.randomBytes(32).toString('hex');

function getSessionSecret(): string {
  const configured = process.env.AUTH_TOKEN_SECRET?.trim();
  return configured && configured.length >= 16 ? configured : EPHEMERAL_SESSION_SECRET;
}

export function hashPassword(password: string, saltHex?: string): string {
  const salt = saltHex || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  if (!password || !storedHash || typeof storedHash !== 'string') {
    return false;
  }
  const parts = storedHash.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') {
    return false;
  }
  const [, salt, expectedHex] = parts;
  if (!salt || !expectedHex) {
    return false;
  }
  try {
    const derivedBuf = crypto.scryptSync(password, salt, 64);
    const expectedBuf = Buffer.from(expectedHex, 'hex');
    if (derivedBuf.length !== expectedBuf.length) {
      return false;
    }
    return crypto.timingSafeEqual(derivedBuf, expectedBuf);
  } catch {
    return false;
  }
}

// Pre-computed salted scrypt hashes for NusaDrive Batam accounts (no plaintext secrets stored)
export const BUILT_IN_ACCOUNTS: Record<string, BuiltInAccountConfig> = {
  zikra: {
    username: 'Zikra',
    displayName: 'Zikra',
    email: 'zikradesta@gmail.com',
    role: 'customer',
    fallbackUid: 'jhiucLrK9HgvJnpMtG9wRm1wJfI3',
    passwordHash:
      'scrypt$f884a1367206d64c5274f5f9fe20899f$a3c72ec8063ea5386ba6aaa9db45ae7cd83c54e4b91c59d8eede346d5a39206110da5715bb10e6f39c6251ebb552d8269c5ebc17e623b26dce3389557053fa9b',
  },
  rizky: {
    username: 'Rizky',
    displayName: 'Rizky',
    email: 'rizkymsur@gmail.com',
    role: 'owner',
    fallbackUid: '0ZEkwepusXXYdFAPQ6abeAFPcNy2',
    passwordHash:
      'scrypt$988a78db3c8dbba515a5108d2fb4be5a$abce0c341e91dd7f9439da5bc83a0c3ddabd241278efe5400dc0e84cee9cfb9a1daf5b7551e46e56a59e946d94150e81b6d3700ae6d2721f1132cff0d52572f3',
  },
};

export function normalizeUsername(raw?: string | null): string {
  return String(raw || '').trim().toLowerCase();
}

export function findBuiltInAccount(username: string): BuiltInAccountConfig | null {
  const key = normalizeUsername(username);
  return BUILT_IN_ACCOUNTS[key] ?? null;
}

export function validateRegistrationInput(input: {
  name: string;
  username: string;
  email?: string;
  password: string;
  confirmPassword?: string;
  phone?: string;
}): {
  valid: boolean;
  error?: string;
  cleanUsername?: string;
  cleanEmail?: string;
  cleanName?: string;
  cleanPhone?: string;
  hasExplicitEmail?: boolean;
} {
  const cleanName = String(input.name || '').trim();
  const cleanUsername = String(input.username || '').trim();
  const normalizedUsername = normalizeUsername(cleanUsername);
  const rawEmail = String(input.email || '').trim().toLowerCase();
  const password = String(input.password || '');
  const rawPhone = String(input.phone || '').trim();

  if (cleanName.length < 2) {
    return { valid: false, error: 'Nama lengkap minimal 2 karakter.' };
  }
  if (!/^[a-zA-Z0-9_.-]{3,32}$/.test(cleanUsername)) {
    return {
      valid: false,
      error: 'Username harus 3–32 karakter (huruf, angka, titik, atau garis bawah).',
    };
  }
  if (BUILT_IN_ACCOUNTS[normalizedUsername]) {
    return { valid: false, error: 'Username tersebut sudah terdaftar. Gunakan username lain.' };
  }

  let cleanEmail = `${normalizedUsername}@pelanggan.nusadrive.local`;
  let hasExplicitEmail = false;
  if (rawEmail) {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail)) {
      return { valid: false, error: 'Masukkan alamat email yang valid.' };
    }
    cleanEmail = rawEmail;
    hasExplicitEmail = true;
  }

  if (password.length < 6) {
    return { valid: false, error: 'Kata sandi minimal 6 karakter.' };
  }
  if (input.confirmPassword !== undefined && input.confirmPassword !== password) {
    return { valid: false, error: 'Konfirmasi kata sandi tidak cocok.' };
  }

  let cleanPhone = '';
  if (rawPhone) {
    const digits = rawPhone.replace(/\D/g, '');
    if (digits.length < 9 || digits.length > 15) {
      return { valid: false, error: 'Nomor WhatsApp harus 9–15 digit angka.' };
    }
    cleanPhone = digits.startsWith('0')
      ? `62${digits.slice(1)}`
      : digits.startsWith('62')
      ? digits
      : `62${digits}`;
  }

  return {
    valid: true,
    cleanName,
    cleanUsername,
    cleanEmail,
    cleanPhone,
    hasExplicitEmail,
  };
}

export function signSessionToken(
  user: {
    uid: string;
    email: string;
    name: string;
    username: string;
    role: UserRole;
  },
  ttlSeconds = 60 * 60 * 24,
  nowMs = Date.now()
): string {
  const iat = Math.floor(nowMs / 1000);
  const payload: SessionTokenPayload = {
    uid: user.uid,
    email: user.email,
    name: user.name,
    username: user.username,
    role: user.role,
    iat,
    exp: iat + ttlSeconds,
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sigB64 = crypto
    .createHmac('sha256', getSessionSecret())
    .update(payloadB64)
    .digest('base64url');
  return `${payloadB64}.${sigB64}`;
}

export function verifySessionToken(
  token: string,
  nowMs = Date.now()
): SessionTokenPayload | null {
  if (!token || typeof token !== 'string') {
    return null;
  }
  const parts = token.trim().split('.');
  if (parts.length !== 2) {
    return null;
  }
  const [payloadB64, providedSigB64] = parts;
  if (!payloadB64 || !providedSigB64) {
    return null;
  }

  const expectedSigB64 = crypto
    .createHmac('sha256', getSessionSecret())
    .update(payloadB64)
    .digest('base64url');

  const providedBuf = Buffer.from(providedSigB64, 'utf8');
  const expectedBuf = Buffer.from(expectedSigB64, 'utf8');
  if (providedBuf.length !== expectedBuf.length) {
    return null;
  }
  if (!crypto.timingSafeEqual(providedBuf, expectedBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(payloadB64, 'base64url').toString('utf8')
    ) as SessionTokenPayload;
    if (!parsed || !parsed.uid || !parsed.email || typeof parsed.exp !== 'number') {
      return null;
    }
    const nowSec = Math.floor(nowMs / 1000);
    if (parsed.exp <= nowSec) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}
