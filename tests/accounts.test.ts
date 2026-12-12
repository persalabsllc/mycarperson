import { strict as assert } from "node:assert";
import test from "node:test";
import {
  accountHandle, checkPassword, digest, hashPassword, matchesDigest,
  newRecoveryCode, normalizeRecoveryCode, validPassword,
} from "../src/lib/account-credentials";

test("claims normalize handles and reject app routes and example identities", () => {
  assert.equal(accountHandle(" KyLe "), "kyle");
  assert.equal(accountHandle("new-bern"), "new-bern");
  for (const value of ["Account", "examples", "reviews", "STUDIO", "alex-morgan", "new--bern", "foo/bar"]) {
    assert.equal(accountHandle(value), null);
  }
});

test("password hashes use independent salts and compare the entire password", async () => {
  const password = "green truck red truck";
  const first = await hashPassword(password);
  assert.notEqual(first, await hashPassword(password));
  assert.equal(await checkPassword(password, first), true);
  assert.equal(await checkPassword(password + "!", first), false);
  assert.equal(await checkPassword(password), false);
  assert.equal(validPassword("short"), false);
  assert.equal(validPassword("x".repeat(129)), false);
});

test("recovery codes accept pasted formatting and founder reservations fail closed", () => {
  const code = newRecoveryCode();
  const normalized = normalizeRecoveryCode(code);
  assert.match(normalized, /^[0-9a-f]{40}$/);
  assert.equal(normalizeRecoveryCode(code.replaceAll("-", " ").toUpperCase()), normalized);
  assert.notEqual(newRecoveryCode(), code);
  assert.equal(matchesDigest(normalized, digest(normalized)), true);
  assert.equal(matchesDigest("incorrect", digest(normalized)), false);
  assert.equal(matchesDigest("", undefined), false);
  assert.equal(matchesDigest("", "bad"), false);
});
