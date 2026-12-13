import { createHash, randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { canModerate } from "./customer-reviews";
import { invitationOpen, type ReviewInvite, type CustomerReview, type ReportReason } from "./review-types";

const DAY = 86_400_000;
export const customerReviewInput = z.object({
  name: z.string().trim().min(2).max(65).regex(/^[^\p{Cc}]+$/u),
  rating: z.coerce.number().int().min(1).max(5),
  text: z.string().trim().min(10).max(2000).regex(/^[^\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]+$/u),
  consent: z.literal("yes"),
});
export const uuidPattern = /^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i;
export class ReviewInputError extends Error {}
type ReviewState = {
  profiles: { accountId: string; handle: string }[];
  reviewInvites: ReviewInvite[];
  reviews: CustomerReview[];
};

export function prepareInvitation(accountId: string, label: string, now: number) {
  if (label.length > 60) throw new ReviewInputError("Keep the private label under 61 characters.");
  const secret = randomBytes(32).toString("base64url");
  const invite: ReviewInvite = {
    id: randomUUID(), accountId, tokenHash: digest(secret), label, createdAt: now,
    expiresAt: now + 30 * DAY, usedAt: null, revokedAt: null,
  };
  return { invite, path: `/review/${invite.id}#${secret}` };
}

function digest(secret: string) {
  return createHash("sha256").update(secret).digest("hex");
}

export function issueInvitation(state: ReviewState, invite: ReviewInvite, now: number) {
  if (!state.profiles.some(profile => profile.accountId === invite.accountId))
    throw new ReviewInputError("Publish your profile first to invite a customer.");
  const owned = state.reviewInvites.filter(item => item.accountId === invite.accountId);
  if (owned.filter(item => invitationOpen(item, now)).length >= 50)
    throw new ReviewInputError("You have 50 open invitations. Revoke an unused link before creating another.");
  if (owned.filter(item => item.createdAt > now - DAY).length >= 100)
    throw new ReviewInputError("You’ve reached today’s invitation limit. Try again tomorrow.");
  state.reviewInvites = state.reviewInvites.filter(item => item.expiresAt > now - 60 * DAY);
  state.reviewInvites.push(invite);
}

export function acceptReview(state: ReviewState, id: string, secret: string, input: unknown, now: number) {
  const invite = state.reviewInvites.find(item => item.id === id);
  const profile = invite && state.profiles.find(item => item.accountId === invite.accountId);
  if (!invite || !profile || !invitationOpen(invite, now) || !/^[\w-]{43}$/.test(secret) ||
      !timingSafeEqual(Buffer.from(invite.tokenHash, "hex"), Buffer.from(digest(secret), "hex")))
    throw new ReviewInputError("This invitation is unavailable. Ask for a new link to leave a review.");
  const parsed = customerReviewInput.safeParse(input);
  if (!parsed.success)
    throw new ReviewInputError("Enter a display name, choose 1–5 stars, write 10–2,000 characters, and confirm permission to publish.");
  const { name, rating, text } = parsed.data;
  state.reviews.push({
    id: randomUUID(), invitationId: id, accountId: invite.accountId, name, rating, text,
    createdAt: new Date(now).toISOString(), reports: [], moderation: null,
  });
  invite.usedAt = now;
  return profile.handle;
}

type ReportBucket = { key: string; count: number; resetsAt: number };

export function flagReview(
  state: { reviews: CustomerReview[]; authAttempts: ReportBucket[] },
  id: string, reason: ReportReason, reporterKey: string, now: number,
) {
  const review = state.reviews.find(item => item.id === id && item.moderation?.status !== "hidden");
  if (!review) throw new ReviewInputError("This review is unavailable.");
  if (review.reports.some(report => report.reason === reason)) return;
  state.authAttempts = state.authAttempts.filter(item => item.resetsAt > now);
  const existing = state.authAttempts.find(item => item.key === reporterKey);
  if (existing && existing.count >= 12) throw new ReviewInputError("Too many reports. Try again in an hour.");
  if (existing) existing.count++;
  else state.authAttempts.push({ key: reporterKey, count: 1, resetsAt: now + 3_600_000 });
  review.reports.push({ reason, reportedAt: new Date(now).toISOString() });
}

export function applyModeration(
  state: Pick<ReviewState, "reviews" | "profiles">, id: string,
  account: { id: string; handle: string } | null,
  status: "visible" | "hidden", note: string, now: number,
) {
  if (!account || !canModerate(account)) throw new ReviewInputError("Moderator access is required.");
  const review = state.reviews.find(item => item.id === id && item.reports.length > 0);
  if (!review) throw new ReviewInputError("This review is unavailable.");
  review.moderation = { status, at: new Date(now).toISOString(), by: account.id, note };
  return state.profiles.find(profile => profile.accountId === review.accountId)?.handle;
}
