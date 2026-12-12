import test from "node:test";
import assert from "node:assert/strict";
import { accountReturnPath } from "../src/lib/account-return";

test("network sign-in resumes only on the private network or a member profile", () => {
  assert.equal(accountReturnPath("/account/network"), "/account/network");
  assert.equal(accountReturnPath("/taylor-pilot"), "/taylor-pilot");
  for (const invalid of [undefined, ["/taylor-pilot"], "//example.org", "/\\example.org", "/account", "/account/network/extra", "/abc?x=1", "/abc#x", "/%2fexample.org", "/abc\n"]) {
    assert.equal(accountReturnPath(invalid), null);
  }
});
