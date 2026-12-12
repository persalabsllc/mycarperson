import assert from "node:assert/strict";
import test from "node:test";
import { nextReferralState, ReferralError, type ReferralSnapshot } from "../src/lib/referral-workflow";

const pending: ReferralSnapshot = {
  referrer_id: "former-manager", candidate_id: "technician", revision: "r1", state: "pending", available: true,
};

test("only the suggested colleague can consent to an introduction or decline it", () => {
  assert.equal(nextReferralState(pending, "technician", "r1", "accept"), "introduced");
  assert.equal(nextReferralState(pending, "technician", "r1", "decline"), "declined");
  for (const actor of ["former-manager", "job-owner", "unrelated-member"]) {
    for (const action of ["accept", "decline"] as const) {
      assert.throws(() => nextReferralState(pending, actor, "r1", action), ReferralError);
    }
  }
  assert.throws(() => nextReferralState(pending, "technician", "old", "accept"), ReferralError);
  assert.throws(() => nextReferralState({ ...pending, available: false }, "technician", "r1", "accept"), ReferralError);
});

test("a referrer may cancel a pending suggestion and a candidate may decline an unavailable job", () => {
  const unavailable = { ...pending, available: false };
  assert.equal(nextReferralState(unavailable, "former-manager", "r1", "cancel"), "cancelled");
  assert.equal(nextReferralState(unavailable, "technician", "r1", "decline"), "declined");
  assert.throws(() => nextReferralState(pending, "technician", "r1", "cancel"), ReferralError);
  assert.throws(() => nextReferralState(pending, "technician", "r1", "withdraw"), ReferralError);
});

test("after disclosure only the candidate may withdraw, even if the job closes or the connection ends", () => {
  const introduction: ReferralSnapshot = { ...pending, state: "introduced", available: false, revision: "r2" };
  assert.equal(nextReferralState(introduction, "technician", "r2", "withdraw"), "withdrawn");
  assert.throws(() => nextReferralState(introduction, "technician", "r1", "withdraw"), ReferralError);
  for (const actor of ["former-manager", "job-owner", "unrelated-member"]) {
    assert.throws(() => nextReferralState(introduction, actor, "r2", "withdraw"), ReferralError);
  }
  assert.throws(() => nextReferralState(introduction, "former-manager", "r2", "cancel"), ReferralError);
  for (const state of ["declined", "cancelled", "withdrawn"] as const) {
    assert.throws(() => nextReferralState({ ...pending, state }, "technician", "r1", "accept"), ReferralError);
  }
});
