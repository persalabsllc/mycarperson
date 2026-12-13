import { z } from "zod";
import { createHash, createHmac, randomBytes, randomInt } from "node:crypto";
import { customerReviewInput, ReviewInputError } from "./review-workflow";

export const deskReviewInput = customerReviewInput.extend({ email: z.string().trim().max(254).pipe(z.email()) });
export function parseDeskReview(input: unknown) {
  const result = deskReviewInput.safeParse(input);
  if (!result.success) throw new ReviewInputError("Enter your display name, a 1–5 rating, 10–2,000 characters about your experience and a valid confirmation email. Give permission to publish.");
  return result.data;
}
export function newDeskReviewToken() {
  return randomBytes(32).toString("base64url");
}
export function deskTokenHash(value: string) {
  return createHash("sha256").update(value).digest("hex");
}
export function deskReviewFingerprint(key: string, scope: string, value: string) {
  return createHmac("sha256", key).update(scope + "\0" + value).digest("hex");
}
export const deskReviewSecretValid = (input: string) => /^[\w-]{43}$/.test(input);

const alphabet = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
export function newDeskReviewCode() {
  return Array.from({length: 10}, () => alphabet[randomInt(alphabet.length)]).join("");
}
export function normalizeDeskReviewCode(value: unknown) {
  if (typeof value !== "string" || value.length > 24) return "";
  const code = value.toUpperCase().replace(/[ -]/g, "");
  return code.length === 10 && [...code].every(letter => alphabet.includes(letter)) ? code : "";
}
