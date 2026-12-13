import test from "node:test";
import assert from "node:assert/strict";
import { accountReturnPath } from "../src/lib/account-return";

test("sign-in resumes at a member profile, a private inbox, a conversation or a specific job", () => {
  for (const path of [
    "/account/desk-tent", "/t/aBcD1234_-abCDef1234_-aB",
    "/studio", "/account/profile", "/account/feed", "/account/careers", "/account/careers/new", "/account/careers/referrals",
    "/account/careers?view=responses", "/account/careers/011aecc8-0e9a-4a81-a37f-625bc3d23300",
    "/account/network", "/account/messages", "/account/messages/taylor-pilot", "/account/recommendations",
    "/account/recommendations?job=011aecc8-0e9a-4a81-a37f-625bc3d23300", "/taylor-pilot",
  ]) assert.equal(accountReturnPath(path), path);

  for (const invalid of [
    "/t/short", "/t/aBcD1234_-abCDef1234_-aB?secret=private", "/t/aBcD1234_-abCDef1234_-aB/review",
    "/studio?next=//example.org", "/studio/extra", "/account/feed?next=//example.org", "/account/careers/bad-id", "/account/careers//example.org",
    undefined, ["/taylor-pilot"], "//example.org", "/\\example.org", "/account", "/account/network/extra",
    "/abc?x=1", "/abc#x", "/%2fexample.org", "/abc\n", "/account/messages//example.org",
    "/account/messages/%2F%2Fevil.example", "/account/recommendations?job=wrong",
    "/account/recommendations?job=011aecc8-0e9a-4a81-a37f-625bc3d23300&next=elsewhere",
  ]) assert.equal(accountReturnPath(invalid), null);
});
