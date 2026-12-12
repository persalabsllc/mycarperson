import assert from "node:assert/strict";
import test from "node:test";
import { maxFeedPhotoAltLength, maxShareNoteLength, maxUpdateLength } from "../src/lib/feed-types";
import { encodeFeedCursor, feedId, feedPhotoAlt, feedText, parseFeedCursor } from "../src/lib/feed-validation";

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

test("a photo can stand on its own or accompany a full-length update", () => {
  assert.equal(feedText(null, false, true), "");
  assert.equal(feedText(" ", false, true), "");
  assert.throws(() => feedText("", false, false));
  const caption = "f".repeat(maxUpdateLength);
  assert.equal(feedText(caption, false, true), caption);
  assert.throws(() => feedText(caption + "f", false, true));
});

test("photo descriptions are optional, bounded plain text belonging to a photo", () => {
  assert.equal(feedPhotoAlt(null, false), null);
  assert.equal(feedPhotoAlt("", true), null);
  assert.equal(feedPhotoAlt("  Left brake caliper  ", true), "Left brake caliper");
  assert.equal(feedPhotoAlt("b".repeat(maxFeedPhotoAltLength), true)?.length, maxFeedPhotoAltLength);
  for (const value of ["a".repeat(maxFeedPhotoAltLength + 1), "two\nlines", "bad\u0000text", new Blob()]) {
    assert.throws(() => feedPhotoAlt(value, true));
  }
  assert.throws(() => feedPhotoAlt("Description without a photo", false));
});
