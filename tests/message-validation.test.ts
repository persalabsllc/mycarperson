import assert from "node:assert/strict";
import test from "node:test";
import { maxMessageLength } from "../src/lib/message-types";
import { messageText, validMessageId, validMessageHandle, validMessageToken } from "../src/lib/message-validation";

test("direct messages preserve newlines and validate bounded plain text", () => {
  assert.equal(messageText("  Hi!\r\nGood to hear from you.  "), "Hi!\nGood to hear from you.");
  assert.equal(messageText("A".repeat(maxMessageLength)).length, maxMessageLength);
  for (const value of [null, 123, "", "  \n  ", "abc\u0000def", "a".repeat(maxMessageLength + 1)]) {
    assert.throws(() => messageText(value));
  }
});

test("thread handles, operation tokens and pagination values accept only canonical IDs", () => {
  assert.equal(validMessageHandle("kyle"), true);
  for (const handle of ["alex-morgan", "account", "./kyle", "kyle ", "KYLE", null]) assert.equal(validMessageHandle(handle), false);
  assert.equal(validMessageToken("1767ef12-4011-4fdd-9171-008fa2b6c0bf"), true);
  assert.equal(validMessageToken("7"), false);
  for (const id of ["1", "823001", "9223372036854775807"]) assert.equal(validMessageId(id), true);
  for (const id of [0, "0", "-1", "0001", "2e3", "9223372036854775808", "10000000000000000000"]) assert.equal(validMessageId(id), false);
});
