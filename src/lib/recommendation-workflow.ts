import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { samePositionIdentity, type WorkPosition } from "./work-history";
import type { RecommendationAction, RecommendationStatus } from "./recommendation-types";

export class RecommendationError extends Error {}
export const validId = /^[a-f\d]{8}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{12}$/i;
export const unavailable = "This recommendation request is unavailable.";

export function secretPair() {
  const secret = randomBytes(32).toString("base64url");
  return { secret, digest: digest(secret) };
}
function digest(value: string) {
  return createHash("sha256").update(value).digest("hex");
}
export function hasSecret(secret: string, stored: string | null) {
  return Boolean(stored && /^[\w-]{43}$/.test(secret) && /^[a-f0-9]{64}$/.test(stored) &&
    timingSafeEqual(Buffer.from(digest(secret), "hex"), Buffer.from(stored, "hex")));
}

export function detachedJobs(before: WorkPosition[], after: WorkPosition[]) {
  const next = new Map(after.map(job => [job.id, job]));
  return before.filter(job => {
    const current = next.get(job.id);
    return !current || !samePositionIdentity(job, current);
  }).map(job => job.id);
}

type Access = { owner: boolean; author: boolean; isWithdrawalLink: boolean; attached: boolean; state: RecommendationStatus; currentRevision: string };
export function requireRecommendationAction(action: RecommendationAction, revision: string, a: Access) {
  const requiredRole = ["show","hide","cancel"].includes(action) ? a.owner : a.author;
  if (!requiredRole) throw new RecommendationError(unavailable);
  if (!(action === "withdraw" && a.isWithdrawalLink) && revision !== a.currentRevision)
    throw new RecommendationError("This request changed. Refresh the page to see its current state.");
  if (action !== "withdraw" && !a.attached) throw new RecommendationError("This job has been archived.");
  const requiredStatus = ["show","hide","withdraw"].includes(action) ? "submitted" : "pending";
  if (a.state !== requiredStatus) throw new RecommendationError("This request is already closed or has changed.");
}
export function recommendationText(value: string, field: string, min: number, max: number) {
  const text = value.trim();
  if (text.length < min || text.length > max || /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(text) ||
    (field !== "Recommendation" && /[\r\n\t]/.test(text))) {
    throw new RecommendationError(`${field} must be between ${min} and ${max} characters.`);
  }
  return text;
}
