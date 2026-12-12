import { test } from "node:test";
import assert from "node:assert/strict";
import { acceptReview, applyModeration, flagReview, issueInvitation, prepareInvitation } from "../src/lib/review-workflow";
import { publicReviewsFor, type CustomerReview, type ReviewInvite } from "../src/lib/review-types";
const now = 1_800_000_000_000;
function state() {
  return {
    profiles: [{ accountId: "member-1", handle: "employee" }],
    reviewInvites: [] as ReviewInvite[],
    reviews: [] as CustomerReview[],
  };
}
const valid = { name: "Alex M.", text: "The team explained the steps to me.", rating: "3", consent: "yes" };

test("opening an invite leaves it usable, while one successful submission consumes it", () => {
  const s = state();
  const { invite, path } = prepareInvitation("member-1", "private label", now);
  issueInvitation(s, invite, now);
  const secret = path.split("#")[1];
  assert.equal(path.split("#")[0], `/review/${invite.id}`);
  assert.equal(JSON.stringify(s).includes(secret), false);
  assert.throws(() => acceptReview(s, invite.id, "a".repeat(43), valid, now));
  assert.throws(() => acceptReview(s, invite.id, secret, { ...valid, consent: "" }, now));
  assert.equal(s.reviewInvites[0].usedAt, null);
  assert.equal(acceptReview(s, invite.id, secret, valid, now), "employee");
  assert.throws(() => acceptReview(s, invite.id, secret, valid, now));
  assert.equal(s.reviews.length, 1);
  assert.equal(s.reviews[0].rating, 3);
});

test("revoked and expired links cannot post, nor may an unpublished owner issue invitations", () => {
  for (const closed of ["expired", "revoked", "unpublished"]) {
    const s = state();
    const { invite, path } = prepareInvitation("member-1", "", now);
    issueInvitation(s, invite, now);
    if (closed === "expired") invite.expiresAt = now;
    if (closed === "revoked") invite.revokedAt = now;
    if (closed === "unpublished") {
      s.profiles = [];
      assert.throws(() => issueInvitation(s, invite, now));
    }
    assert.throws(() => acceptReview(s, invite.id, path.split("#")[1], valid, now));
    assert.equal(s.reviews.length, 0);
  }
});

test("reports do not automatically hide ratings and public results omit private metadata", () => {
  const s = state();
  const { invite, path } = prepareInvitation("member-1", "", now);
  issueInvitation(s, invite, now);
  acceptReview(s, invite.id, path.split("#")[1], valid, now);
  s.reviews[0].reports.push({ reason: "Spam or unrelated content", reportedAt: new Date(now).toISOString() });
  const [review] = publicReviewsFor(s.reviews, "member-1");
  assert.equal(review.rating, 3);
  assert.deepEqual(Object.keys(review).sort(), ["createdAt", "id", "name", "rating", "text"]);
  assert.deepEqual(publicReviewsFor(s.reviews, "another-member"), []);
  s.reviews[0].moderation = { status: "hidden", by: "mod", note: "Includes personal details.", at: new Date(now).toISOString() };
  assert.deepEqual(publicReviewsFor(s.reviews, "member-1"), []);
});

test("moderator decisions require a reported review and permissions; repeated reports are bounded", () => {
  const s = { ...state(), authAttempts: [] as { key: string; count: number; resetsAt: number }[] };
  const { invite, path } = prepareInvitation("member-1", "", now);
  issueInvitation(s, invite, now);
  acceptReview(s, invite.id, path.split("#")[1], { ...valid, rating: "1" }, now);
  const id = s.reviews[0].id;
  const admin = { id: "founder-id", handle: "kyle" };
  const member = { id: "member-1", handle: "employee" };
  assert.throws(() => applyModeration(s, id, admin, "hidden", "Contains phone number", now));
  flagReview(s, id, "Private or identifying information", "bucket", now);
  flagReview(s, id, "Private or identifying information", "bucket", now);
  assert.equal(s.reviews[0].reports.length, 1);
  assert.equal(s.authAttempts[0].count, 1);
  assert.equal(publicReviewsFor(s.reviews, member.id).length, 1);
  assert.throws(() => applyModeration(s, id, member, "hidden", "I prefer 5 stars", now));
  assert.equal(applyModeration(s, id, admin, "hidden", "Contains phone number", now), "employee");
  assert.equal(publicReviewsFor(s.reviews, member.id).length, 0);
  applyModeration(s, id, admin, "visible", "Restored after assessment", now);
  assert.equal(publicReviewsFor(s.reviews, member.id).length, 1);
  s.authAttempts[0].count = 12;
  assert.throws(() => flagReview(s, id, "Spam or unrelated content", "bucket", now));
  flagReview(s, id, "Spam or unrelated content", "bucket", now + 3_600_001);
});
