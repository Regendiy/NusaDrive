import type { UserProfile, UserRole } from '../types';

export interface StaticAccountRecord {
  uid: string;
  username: string;
  name: string;
  email: string;
  phone: string;
  role: UserRole;
  passwordHash: string;
}

export interface StorageLike {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
}

export const STATIC_CUSTOMERS_STORAGE_KEY = 'nusadrive_static_customers_v1';

// Pre-computed salted SHA-256 digests for static hosting fallback (GitHub Pages / dist).
// Zero plaintext credentials are stored in client source code.
const BUILT_IN_STATIC_ACCOUNTS: Record<string, StaticAccountRecord> = {
  zikra: {
    uid: 'jhiucLrK9HgvJnpMtG9wRm1wJfI3',
    username: 'Zikra',
    name: 'Zikra',
    email: 'zikradesta@gmail.com',
    phone: '',
    role: 'customer',
    passwordHash:
      'sha256$069fb09a4be86ca0e6b5db0d24d821e3$13ec3442b736a51172529b78ba76a0922465abaf32084f4a32edc43092fba49a',
  },
  rizky: {
    uid: '0ZEkwepusXXYdFAPQ6abeAFPcNy2',
    username: 'Rizky',
    name: 'Rizky',
    email: 'rizkymsur@gmail.com',
    phone: '',
    role: 'owner',
    passwordHash:
      'sha256$8b9ce5dd1371993be91670a78e80ae8e$eae65ed704b132d2bce48af43779e1751eb3fd6ebb1be6c16d9d5a97b23bb2c6',
  },
};

const SHA256_K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

function rightRotate(value: number, amount: number): number {
  return (value >>> amount) | (value << (32 - amount));
}

export function sha256Hex(message: string): string {
  const bytes = new TextEncoder().encode(message);
  const bitLen = bytes.length * 8;
  const paddedLen = Math.ceil((bytes.length + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLen);
  padded.set(bytes);
  padded[bytes.length] = 0x80;

  const view = new DataView(padded.buffer);
  const highBits = Math.floor(bitLen / 0x100000000);
  const lowBits = bitLen >>> 0;
  view.setUint32(paddedLen - 8, highBits, false);
  view.setUint32(paddedLen - 4, lowBits, false);

  const h = new Uint32Array([
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
    0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
  ]);
  const w = new Uint32Array(64);

  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i += 1) {
      w[i] = view.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i += 1) {
      const s0 = rightRotate(w[i - 15], 7) ^ rightRotate(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rightRotate(w[i - 2], 17) ^ rightRotate(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }

    let [a, b, c, d, e, f, g, hh] = h;
    for (let i = 0; i < 64; i += 1) {
      const s1 = rightRotate(e, 6) ^ rightRotate(e, 11) ^ rightRotate(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (hh + s1 + ch + SHA256_K[i] + w[i]) >>> 0;
      const s0 = rightRotate(a, 2) ^ rightRotate(a, 13) ^ rightRotate(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (s0 + maj) >>> 0;

      hh = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    h[0] = (h[0] + a) >>> 0;
    h[1] = (h[1] + b) >>> 0;
    h[2] = (h[2] + c) >>> 0;
    h[3] = (h[3] + d) >>> 0;
    h[4] = (h[4] + e) >>> 0;
    h[5] = (h[5] + f) >>> 0;
    h[6] = (h[6] + g) >>> 0;
    h[7] = (h[7] + hh) >>> 0;
  }

  return Array.from(h)
    .map((word) => word.toString(16).padStart(8, '0'))
    .join('');
}

function randomHex(byteCount = 16): string {
  const arr = new Uint8Array(byteCount);
  if (typeof globalThis.crypto?.getRandomValues === 'function') {
    globalThis.crypto.getRandomValues(arr);
  } else {
    for (let i = 0; i < byteCount; i += 1) {
      arr[i] = Math.floor(Math.random() * 256);
    }
  }
  return Array.from(arr)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function hashStaticPassword(password: string, saltHex?: string): string {
  const salt = saltHex || randomHex(16);
  const digest = sha256Hex(`${salt}:${password}`);
  return `sha256$${salt}$${digest}`;
}

export function verifyStaticPassword(password: string, storedHash: string): boolean {
  if (!password || !storedHash) return false;
  const parts = storedHash.split('$');
  if (parts.length !== 3 || parts[0] !== 'sha256') return false;
  const [, salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  const actualHex = sha256Hex(`${salt}:${password}`);
  if (actualHex.length !== expectedHex.length) return false;
  let diff = 0;
  for (let i = 0; i < actualHex.length; i += 1) {
    diff |= actualHex.charCodeAt(i) ^ expectedHex.charCodeAt(i);
  }
  return diff === 0;
}

export function isStaticHostingHostname(hostname?: string): boolean {
  const host = String(hostname || '').toLowerCase();
  return host.endsWith('.github.io');
}

export function shouldUseStaticAuthFallback(params: {
  hostname?: string;
  status?: number;
  contentType?: string;
  networkError?: boolean;
}): boolean {
  if (isStaticHostingHostname(params.hostname)) return true;
  if (params.networkError) return true;
  if (params.status === 404 || params.status === 405) return true;
  if (typeof params.contentType === 'string' && !params.contentType.includes('application/json')) {
    return true;
  }
  return false;
}

export function isStaticSessionToken(token?: string | null): boolean {
  return typeof token === 'string' && token.startsWith('static.');
}

function getDefaultStorage(): StorageLike | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // Ignore storage access restrictions
  }
  return null;
}

function readStaticCustomers(storage: StorageLike | null): StaticAccountRecord[] {
  if (!storage) return [];
  try {
    const raw = storage.getItem(STATIC_CUSTOMERS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeStaticCustomers(storage: StorageLike | null, records: StaticAccountRecord[]): void {
  if (!storage) return;
  try {
    storage.setItem(STATIC_CUSTOMERS_STORAGE_KEY, JSON.stringify(records));
  } catch {
    // Ignore storage quota errors
  }
}

function toUserProfile(record: StaticAccountRecord): UserProfile {
  return {
    id: 0,
    uid: record.uid,
    username: record.username,
    email: record.email,
    name: record.name,
    phone: record.phone,
    role: record.role,
  };
}

export function loginStaticAccount(params: {
  username: string;
  password: string;
  storage?: StorageLike | null;
}): { ok: true; token: string; user: UserProfile } | { ok: false; error: string } {
  const normalized = params.username.trim().toLowerCase();
  const password = params.password || '';
  if (!normalized || !password) {
    return { ok: false, error: 'Username dan kata sandi wajib diisi.' };
  }

  const builtIn = BUILT_IN_STATIC_ACCOUNTS[normalized];
  if (builtIn) {
    if (!verifyStaticPassword(password, builtIn.passwordHash)) {
      return { ok: false, error: 'Username atau kata sandi salah.' };
    }
    return {
      ok: true,
      token: `static.${builtIn.uid}.${builtIn.role}`,
      user: toUserProfile(builtIn),
    };
  }

  const storage = params.storage === undefined ? getDefaultStorage() : params.storage;
  const customers = readStaticCustomers(storage);
  const found = customers.find((c) => c.username.toLowerCase() === normalized);
  if (!found || !verifyStaticPassword(password, found.passwordHash)) {
    return { ok: false, error: 'Username atau kata sandi salah.' };
  }

  return {
    ok: true,
    token: `static.${found.uid}.customer`,
    user: toUserProfile({ ...found, role: 'customer' }),
  };
}

export function registerStaticCustomer(params: {
  name: string;
  username: string;
  password: string;
  confirmPassword?: string;
  phone?: string;
  storage?: StorageLike | null;
}): { ok: true; token: string; user: UserProfile } | { ok: false; error: string } {
  const cleanName = params.name.trim();
  const cleanUsername = params.username.trim();
  const normalized = cleanUsername.toLowerCase();
  const password = params.password || '';
  const rawPhone = (params.phone || '').trim();

  if (cleanName.length < 2) {
    return { ok: false, error: 'Nama lengkap minimal 2 karakter.' };
  }
  if (!/^[a-zA-Z0-9_.-]{3,32}$/.test(cleanUsername)) {
    return {
      ok: false,
      error: 'Username harus 3–32 karakter (huruf, angka, titik, atau garis bawah).',
    };
  }
  if (BUILT_IN_STATIC_ACCOUNTS[normalized]) {
    return { ok: false, error: 'Username tersebut sudah terdaftar. Gunakan username lain.' };
  }
  if (password.length < 6) {
    return { ok: false, error: 'Kata sandi minimal 6 karakter.' };
  }
  if (params.confirmPassword !== undefined && params.confirmPassword !== password) {
    return { ok: false, error: 'Konfirmasi kata sandi tidak cocok.' };
  }

  let cleanPhone = '';
  if (rawPhone) {
    const digits = rawPhone.replace(/\D/g, '');
    if (digits.length < 9 || digits.length > 15) {
      return { ok: false, error: 'Nomor WhatsApp harus 9–15 digit angka.' };
    }
    cleanPhone = digits.startsWith('0')
      ? `62${digits.slice(1)}`
      : digits.startsWith('62')
      ? digits
      : `62${digits}`;
  }

  const storage = params.storage === undefined ? getDefaultStorage() : params.storage;
  const existing = readStaticCustomers(storage);
  if (existing.some((c) => c.username.toLowerCase() === normalized)) {
    return { ok: false, error: 'Username sudah digunakan. Silakan pilih username lain.' };
  }

  const record: StaticAccountRecord = {
    uid: `cust-${randomHex(8)}`,
    username: cleanUsername,
    name: cleanName,
    email: `${normalized}@pelanggan.nusadrive.local`,
    phone: cleanPhone,
    role: 'customer',
    passwordHash: hashStaticPassword(password),
  };

  writeStaticCustomers(storage, [record, ...existing]);

  return {
    ok: true,
    token: `static.${record.uid}.customer`,
    user: toUserProfile(record),
  };
}

export function evaluatePasswordStrength(password: string): {
  score: 0 | 1 | 2 | 3 | 4;
  label: string;
  checks: {
    minLength: boolean;
    hasLetter: boolean;
    hasNumberOrSymbol: boolean;
  };
} {
  const minLength = password.length >= 6;
  const hasLetter = /[a-zA-Z]/.test(password);
  const hasNumberOrSymbol = /[0-9!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?]/.test(password);

  if (!password) {
    return {
      score: 0,
      label: 'Belum diisi',
      checks: { minLength: false, hasLetter: false, hasNumberOrSymbol: false },
    };
  }

  let score = 1;
  if (minLength) score += 1;
  if (minLength && hasLetter && hasNumberOrSymbol) score += 1;
  if (password.length >= 10 && hasLetter && hasNumberOrSymbol) score += 1;

  const clamped = Math.min(4, score) as 0 | 1 | 2 | 3 | 4;
  const labels = ['Belum diisi', 'Lemah', 'Cukup', 'Kuat', 'Sangat Kuat'];

  return {
    score: clamped,
    label: labels[clamped],
    checks: { minLength, hasLetter, hasNumberOrSymbol },
  };
}
