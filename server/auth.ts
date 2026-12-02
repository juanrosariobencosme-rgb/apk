import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';

const PASSWORD_HASH_BYTES = 64;

function derivePasswordHash(password: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password, salt, PASSWORD_HASH_BYTES, (error, derivedKey) => {
      if (error) {
        reject(error);
        return;
      }
      resolve(derivedKey);
    });
  });
}

export async function hashPassword(password: string): Promise<{
  salt: string;
  hash: string;
}> {
  const salt = randomBytes(16);
  const hash = await derivePasswordHash(password, salt);
  return { salt: salt.toString('hex'), hash: hash.toString('hex') };
}

export async function verifyPassword(
  password: string,
  saltHex: string,
  hashHex: string
): Promise<boolean> {
  if (!/^[\da-f]{32}$/i.test(saltHex) || !/^[\da-f]{128}$/i.test(hashHex)) {
    return false;
  }
  const expected = Buffer.from(hashHex, 'hex');
  const actual = await derivePasswordHash(password, Buffer.from(saltHex, 'hex'));
  return timingSafeEqual(actual, expected);
}

export function createAccessToken(): string {
  return randomBytes(32).toString('base64url');
}

export function hashAccessToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export function normalizePhone(value: string): string {
  const digits = value.replace(/\D/g, '');
  return digits.length === 11 && digits.startsWith('1')
    ? digits.slice(1)
    : digits;
}

export function isValidAccountProfile(
  value: unknown
): value is {
  role: 'buyer' | 'producer';
  name: string;
  email: string;
  phone: string;
  location: string;
} & Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const profile = value as Record<string, unknown>;
  return (
    (profile.role === 'buyer' || profile.role === 'producer') &&
    typeof profile.name === 'string' &&
    profile.name.trim().length > 0 &&
    profile.name.trim().length <= 120 &&
    typeof profile.email === 'string' &&
    profile.email.trim().length <= 254 &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(profile.email.trim()) &&
    typeof profile.phone === 'string' &&
    normalizePhone(profile.phone).length === 10 &&
    typeof profile.location === 'string' &&
    profile.location.trim().length > 0 &&
    profile.location.trim().length <= 200
  );
}
