import assert from "node:assert/strict";
import test from "node:test";
import { maxShareNoteLength, maxUpdateLength } from "../src/lib/feed-types";
import { encodeFeedCursor, feedId, feedText, parseFeedCursor } from "../src/lib/feed-validation";

const id = "78c4c476-c63d-4053-bebd-c834fb962fbb";

test("network updates and optional share notes keep paragraphs and enforce their own limits", () => {
  assert.equal(feedText("  Delivery update:\r\nOur team is growing.  ", false), "Delivery update:\nOur team is growing.");
  assert.equal(feedText(null, true), "");
  assert.equal(feedText(" ", true), "");
  for (const value of [" ", null, new Blob(), "text\x00", "a".repeat(maxUpdateLength + 1)]) {
    assert.throws(() => feedText(value, false));
  }
  assert.equal(feedText("a".repeat(maxUpdateLength), false).length, maxUpdateLength);
  assert.equal(feedText("a".repeat(maxShareNoteLength), true).length, maxShareNoteLength);
  assert.throws(() => feedText("a".repeat(maxShareNoteLength + 1), true));
});

test("feed cursors round trip exact microseconds, source rank and canonical id", () => {
  const cursor = { stamp: "2026-12-12T14:22:38.232459Z", rank: 1, id };
  assert.deepEqual(parseFeedCursor(encodeFeedCursor(cursor)), cursor);
  assert.deepEqual(parseFeedCursor(encodeFeedCursor({ ...cursor, rank: 0 })), { ...cursor, rank: 0 });
  for (const bad of [undefined, "", "abc", "a".repeat(100), encodeFeedCursor({ ...cursor, rank: 4 }),
    encodeFeedCursor({ ...cursor, stamp: "2024-02-30T01:02:03.000004Z" }),
    encodeFeedCursor({ ...cursor, stamp: "0000-01-01T01:02:03.000004Z" }), encodeFeedCursor({ ...cursor, id: "x" }),
    encodeFeedCursor(cursor) + "~extra"]) assert.equal(parseFeedCursor(bad), null);
});

test("post, target and retry identifiers must be UUIDs", () => {
  assert.equal(feedId(id.toUpperCase()), id);
  for (const value of ["", "post-id", null, 42, new Blob()]) assert.throws(() => feedId(value));
});
