export type ReviewInvite = {
  id: string;
  accountId: string;
  tokenHash: string;
  label: string;
  createdAt: number;
  expiresAt: number;
  usedAt: number | null;
  revokedAt: number | null;
};

export const reportReasons = [
  "Private or identifying information",
  "Harassment or abusive content",
  "Spam or unrelated content",
  "Misrepresented experience",
] as const;
export type ReportReason = (typeof reportReasons)[number];

export type PublicReview = {
  source?: "invitation" | "desk";
  deskMethod?: "email" | "code";
  id: string;
  name: string;
  rating: number;
  text: string;
  createdAt: string;
};

export type CustomerReview = PublicReview & {
  accountId: string;
  invitationId: string;
  reports: { reason: ReportReason; reportedAt: string }[];
  moderation: {
    status: "visible" | "hidden";
    at: string;
    by: string;
    note: string;
  } | null;
};

export function publicReviewsFor(reviews: CustomerReview[], accountId: string): PublicReview[] {
  return reviews
    .filter(review => review.accountId === accountId && review.moderation?.status !== "hidden")
    .map(({ id, name, rating, text, createdAt, source, deskMethod }) => ({ id, name, rating, text, createdAt, ...(source === "desk" ? { source, deskMethod } : {}) }))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function invitationOpen(invite: ReviewInvite, now: number) {
  return !invite.usedAt && !invite.revokedAt && invite.expiresAt > now;
}

export type ReviewResult = { message?: string; error?: string; path?: string };
