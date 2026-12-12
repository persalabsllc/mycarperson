import { z } from "zod";
import type { IntroFields, IntroStatus } from "./customer-intro-types";

export class CustomerIntroError extends Error {}
export const validIntroId = (id: unknown): id is string => typeof id === "string" && z.uuid().safeParse(id).success;

function plain(input: unknown, min: number, max: number, label: string, multiline = false) {
  if (typeof input !== "string") throw new CustomerIntroError(label);
  const value = input.replace(/\r\n?/g, "\n").trim();
  const invalid = multiline ? /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u : /[\u0000-\u001f\u007f]/u;
  if (value.length < min || value.length > max || invalid.test(value)) throw new CustomerIntroError(label);
  return value;
}
export function parseCustomerIntro(input: Record<keyof IntroFields | "consent", unknown>): IntroFields {
  if (input.consent !== "yes") throw new CustomerIntroError("Give permission to be contacted before sending.");
  const name = plain(input.name, 1, 80, "Enter your name (up to 80 characters).");
  const need = plain(input.need, 5, 800, "Describe what you need in 5–800 characters.", true);
  const method = input.method;
  if (method !== "email" && method !== "call" && method !== "text") throw new CustomerIntroError("Choose a contact method.");
  const contact = plain(input.contact, 3, 254, "Enter your contact details.");
  if (method === "email") {
    if (!z.email().safeParse(contact).success) throw new CustomerIntroError("Enter a valid email address.");
  } else if (!/^\+?[\d ().-]+$/.test(contact) || !/^\d{7,15}$/.test(contact.replace(/\D/g, ""))) {
    throw new CustomerIntroError("Enter a phone number with its area code.");
  }
  return { name, method, contact, need };
}
export function parseIntroStatus(input: unknown): IntroStatus | "deleted" {
  if (input === "new" || input === "contacted" || input === "resolved" || input === "deleted") return input;
  throw new CustomerIntroError("Choose an introduction status.");
}
