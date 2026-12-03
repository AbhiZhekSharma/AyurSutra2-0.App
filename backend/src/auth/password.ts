import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';

const prefix = 'scrypt$v1';
const keyLength = 64;
const scryptOptions = { N: 16384, r: 8, p: 1, maxmem: 32 * 1024 * 1024 };
const versionedFormat = /^scrypt\$v1\$([a-f0-9]{32})\$([a-f0-9]{128})$/;
const legacyFormat = /^([a-f0-9]{32}):([a-f0-9]{128})$/;

export const dummyPasswordHash = `${prefix}$${'0'.repeat(32)}$${'0'.repeat(128)}`;

function deriveKey(password: string, salt: string): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password, salt, keyLength, scryptOptions, (error, key) => {
      if (error) reject(error);
      else resolve(key);
    });
  });
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16).toString('hex');
  const key = await deriveKey(password, salt);
  return `${prefix}$${salt}$${key.toString('hex')}`;
}

export function isLegacyPasswordHash(passwordHash: string): boolean {
  return legacyFormat.test(passwordHash);
}

export async function verifyPassword(password: string, passwordHash: string): Promise<boolean> {
  const parts = versionedFormat.exec(passwordHash) ?? legacyFormat.exec(passwordHash);
  if (!parts) return false;
  const [, salt, digest] = parts;
  const key = await deriveKey(password, salt);
  return timingSafeEqual(Buffer.from(digest, 'hex'), key);
}
