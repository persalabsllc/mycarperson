import { draftSchema } from "./draft";

const destinations = new Set(["/studio", "/account/network", "/account/messages", "/account/recommendations", "/account/feed", "/account/profile",
  "/account/careers", "/account/careers/new", "/account/careers/referrals", "/account/careers?view=mine", "/account/careers?view=responses"]);
const jobId = /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i;

export function accountReturnPath(value: unknown) {
  if (typeof value !== "string" || !value.startsWith("/") || value.trim() !== value) return null;
  if (destinations.has(value)) return value;
  const careerPrefix = "/account/careers/";
  if (value.startsWith(careerPrefix) && jobId.test(value.slice(careerPrefix.length))) return value;
  const jobPrefix = "/account/recommendations?job=";
  if (value.startsWith(jobPrefix) && jobId.test(value.slice(jobPrefix.length))) return value;
  const prefix = value.startsWith("/account/messages/") ? "/account/messages/" : "/";
  const handle = value.slice(prefix.length);
  const parsed = draftSchema.shape.slug.safeParse(handle);
  return parsed.success && parsed.data === handle ? value : null;
}
