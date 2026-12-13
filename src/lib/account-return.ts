import { deskTentCodeValid } from "./desk-tent-types";
import { personalInvitePath } from "./network-invite-types";
import { draftSchema } from "./draft";

const destinations = new Set(["/studio", "/account/network", "/account/messages", "/account/recommendations", "/account/feed", "/account/profile",
  "/account/desk-tent", "/account/activity", "/account/customer-intros", "/account/break-rooms",
  "/account/careers", "/account/careers/new", "/account/careers/referrals", "/account/careers?view=mine", "/account/careers?view=responses"]);
const jobId = /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i;

export function accountReturnPath(value: unknown) {
  if (typeof value !== "string" || !value.startsWith("/") || value.trim() !== value) return null;
  if (destinations.has(value) || personalInvitePath(value)) return value;
  if (value.startsWith("/t/") && deskTentCodeValid(value.slice(3))) return value;
  for (const group of ["/account/break-rooms/", "/account/activity/comments/"]) {
    if (value.startsWith(group) && jobId.test(value.slice(group.length))) return value;
  }
  const careerPrefix = "/account/careers/";
  if (value.startsWith(careerPrefix) && jobId.test(value.slice(careerPrefix.length))) return value;
  const jobPrefix = "/account/recommendations?job=";
  if (value.startsWith(jobPrefix) && jobId.test(value.slice(jobPrefix.length))) return value;
  const prefix = value.startsWith("/account/messages/") ? "/account/messages/" : "/";
  const handle = value.slice(prefix.length);
  const parsed = draftSchema.shape.slug.safeParse(handle);
  return parsed.success && parsed.data === handle ? value : null;
}
