import "server-only";
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { DeskTentError } from "./desk-tent-types";

const alphabet = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
export function privateDeskCode(key: Buffer, publicCode: string) {
  // Twenty bytes produce exactly 32 printable symbols. Public codes carry no secret material.
  const bytes = createHmac("sha256", key)
    .update("MyCarPerson desk insert v1\0")
    .update(publicCode)
    .digest()
    .subarray(0, 20);
  let bits = 0,
    pending = 0,
    result = "";
  for (const byte of bytes) {
    pending = (pending << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      bits -= 5;
      result += alphabet[(pending >>> bits) & 31];
    }
  }
  return result;
}

export function deskCodeHash(canonical: string) {
  return createHash("sha256").update(canonical, "ascii").digest("hex");
}

export function matchesDeskCode(proof: string, expected: string) {
  if (typeof proof !== "string" || proof.length > 100) return false;
  const canonical = proof.replace(/[-\s]/g, "").toUpperCase();
  if (!/^[0-9A-HJKMNP-TV-Z]{32}$/.test(canonical)) return false;
  return timingSafeEqual(
    Buffer.from(deskCodeHash(canonical), "hex"),
    Buffer.from(expected, "hex"),
  );
}

export function requireDeskUuid(value: string) {
  if (
    typeof value !== "string" ||
    !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value)
  ) {
    throw new DeskTentError("Reload this page and try again.");
  }
  return value.toLowerCase();
}
