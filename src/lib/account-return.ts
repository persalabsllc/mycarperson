import { draftSchema } from "./draft";

const destinations = new Set(["/account/network", "/account/messages", "/account/recommendations"]);
const jobId = /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i;

export function accountReturnPath(value: unknown) {
  if (typeof value !== "string" || !value.startsWith("/") || value.trim() !== value) return null;
  if (destinations.has(value)) return value;
  const jobPrefix = "/account/recommendations?job=";
  if (value.startsWith(jobPrefix) && jobId.test(value.slice(jobPrefix.length))) return value;
  const prefix = value.startsWith("/account/messages/") ? "/account/messages/" : "/";
  const handle = value.slice(prefix.length);
  const parsed = draftSchema.shape.slug.safeParse(handle);
  return parsed.success && parsed.data === handle ? value : null;
}
