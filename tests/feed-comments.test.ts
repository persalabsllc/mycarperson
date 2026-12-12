import test from "node:test";
import assert from "node:assert/strict";
import { maxCommentLength } from "../src/lib/comment-types";
import { commentCursor, commentSource, commentText } from "../src/lib/comment-validation";

test("comment targets distinguish feed posts (including shares) from direct jobs", () => {
  assert.equal(commentSource("post"), "post");
  assert.equal(commentSource("job"), "job");
  for (const bad of [null, new Blob(), "shared-job", "update", "original", ""]) assert.throws(() => commentSource(bad));
});

test("comment text retains lines and is bounded for both comments and replies", () => {
  assert.equal(commentText(" Career fair\r\nSaturday! "), "Career fair\nSaturday!");
  assert.equal(commentText("c".repeat(maxCommentLength)).length, maxCommentLength);
  for (const bad of [null, new Blob(), "", " \n ", "te\u0000xt", "c".repeat(maxCommentLength + 1)]) {
    assert.throws(() => commentText(bad));
  }
});

test("comment pagination accepts only positive Postgres bigint sequence numbers", () => {
  assert.equal(commentCursor(undefined), null);
  assert.equal(commentCursor("9223372036854775807"), "9223372036854775807");
  for (const bad of ["", "0", "-1", "0001", "1e3", " 3", "9223372036854775808", "1".repeat(100)]) {
    assert.throws(() => commentCursor(bad));
  }
});
