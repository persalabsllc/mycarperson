import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { draftSchema } from "./draft";

const algorithm = "scrypt-v1";
const scryptOptions = { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 };
const keyLength = 64;
const missingHash = [algorithm, "0".repeat(32), "0".repeat(keyLength * 2)].join("$");

export function accountHandle(input: string) {
  const parsed = draftSchema.shape.slug.safeParse(input.trim().toLowerCase());
  return parsed.success ? parsed.data : null;
}

export function digest(value: string) {
  return createHash("sha256").update(value).digest("hex");
}

export function matchesDigest(value: string, expected: string | undefined) {
  if (!expected || !/^[a-fA-F0-9]{64}$/.test(expected)) return false;
  return timingSafeEqual(Buffer.from(digest(value), "hex"), Buffer.from(expected, "hex"));
}

export function validPassword(value: string) {
  return value.length >= 15 && value.length <= 128;
}

function deriveKey(password: string, salt: string) {
  return new Promise<Buffer>((resolve, reject) => {
    scrypt(password, Buffer.from(salt, "hex"), keyLength, scryptOptions, (error, key) => {
      if (error) reject(error);
      else resolve(key);
    });
  });
}

export async function hashPassword(value: string) {
  const salt = randomBytes(16).toString("hex");
  const key = await deriveKey(value, salt);
  return [algorithm, salt, key.toString("hex")].join("$");
}

export async function checkPassword(value: string, stored?: string) {
  const [version, salt, hash] = (stored ?? missingHash).split("$");
  if (version !== algorithm || !/^[a-f0-9]{32}$/.test(salt) || !/^[a-f0-9]{128}$/.test(hash)) {
    return false;
  }
  const candidate = await deriveKey(value, salt);
  return timingSafeEqual(candidate, Buffer.from(hash, "hex")) && Boolean(stored);
}

export function newRecoveryCode() {
  const raw = randomBytes(20).toString("hex");
  return raw.match(/.{4}/g)!.join("-");
}

export function normalizeRecoveryCode(code: string) {
  return code.trim().replace(/[-\s]/g, "").toLowerCase();
}
