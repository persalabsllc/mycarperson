import test from "node:test";
import assert from "node:assert/strict";
import { accountReturnPath } from "../src/lib/account-return";
import { personalInvitePath } from "../src/lib/network-invite-types";

test("a personal invitation survives auth while malformed and external destinations are refused", () => {
  const token = "Ab_9-" + "x".repeat(38);
  const path = "/invite/" + token;
  assert.ok(personalInvitePath(path));
  assert.equal(accountReturnPath(path), path);
  for (const bad of ["/invite/pending", path + "?next=/admin", path + "/more", path.slice(0,-1),
    "/invite/" + token + "x", "//invite/" + token, "https://example.com" + path]) {
    assert.equal(accountReturnPath(bad), null);
  }
  assert.equal(accountReturnPath("/studio"), "/studio");
  assert.equal(accountReturnPath("/account/network"), "/account/network");
});
