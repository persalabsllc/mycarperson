import { z } from "zod";
import { draftSchema } from "./draft";
import { maxMessageLength } from "./message-types";

export class MessageError extends Error {}

export function validMessageHandle(value: unknown): value is string {
  if (typeof value !== "string") return false;
  const parsed = draftSchema.shape.slug.safeParse(value);
  return parsed.success && parsed.data === value;
}

export function validMessageId(value: unknown): value is string {
  return typeof value === "string" && /^[1-9]\d{0,18}$/.test(value)
    && (value.length < 19 || value <= "9223372036854775807");
}

const uuid = z.uuid();
export function validMessageToken(value: unknown): value is string {
  return typeof value === "string" && uuid.safeParse(value).success;
}

export function messageText(value: unknown) {
  if (typeof value !== "string" || value.length > maxMessageLength) {
    throw new MessageError("Use up to 4,000 characters per message.");
  }
  const text = value.trim().replace(/\r\n?/g, "\n");
  if (!text) throw new MessageError("Write a message before sending.");
  if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u.test(text)) {
    throw new MessageError("Remove unsupported control characters from the message.");
  }
  return text;
}
