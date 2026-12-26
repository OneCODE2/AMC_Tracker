import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";

const KEY_LEN = 64;
const SCRYPT_PREFIX = "scrypt";

/**
 * Hash a plaintext password with Node's built-in scrypt and a 16-byte random salt.
 * Format: `scrypt:<saltHex>:<hashHex>`
 */
export function hashPassword(password: string): string {
  if (!password || password.length < 8) {
    throw new Error("Password must be at least 8 characters long.");
  }
  const salt = randomBytes(16).toString("hex");
  const derived = scryptSync(password, salt, KEY_LEN).toString("hex");
  return `${SCRYPT_PREFIX}:${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string | null | undefined): boolean {
  if (!password || !storedHash) return false;
  const parts = storedHash.split(":");
  if (parts.length !== 3) return false;
  const [algo, salt, hashHex] = parts;
  if (algo !== SCRYPT_PREFIX || !salt || !hashHex) return false;

  try {
    const derived = scryptSync(password, salt, KEY_LEN);
    const expected = Buffer.from(hashHex, "hex");
    if (derived.length !== expected.length) return false;
    return timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}
