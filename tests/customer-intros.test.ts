import assert from "node:assert/strict";
import test from "node:test";
import { parseCustomerIntro, parseIntroStatus, validIntroId } from "../src/lib/customer-intro-validation";

const email = { name: " Pat ", method: "email", contact: "pat@example.com", need: "Need a truck\r\nwith room for tools.", consent: "yes" };

test("customer introductions require explicit permission, a usable contact method and plain text", () => {
  assert.deepEqual(parseCustomerIntro(email), { name: "Pat", method: "email", contact: "pat@example.com", need: "Need a truck\nwith room for tools." });
  for (const changes of [
    {consent: null}, {consent: true}, {name: ""}, {name: "Bad\nname"}, {contact: "bad email"},
    {method: "fax"}, {need: "abc"}, {need: "x".repeat(801)}, {need: "hello\u0000there"},
    {method: "call", contact: "12345"}, {method: "text", contact: "letters 9195551212"},
  ]) assert.throws(() => parseCustomerIntro({...email, ...changes}));
  for (const method of ["call", "text"]) {
    const result = parseCustomerIntro({...email, method, contact: "+1 (919) 555-0100"});
    assert.equal(result.method, method);
  }
});

test("the owner can track or delete introductions using expected statuses and public opaque IDs", () => {
  for (const status of ["new", "contacted", "resolved", "deleted"]) assert.equal(parseIntroStatus(status), status);
  assert.throws(() => parseIntroStatus("public"));
  assert.equal(validIntroId("7e00692f-35dc-470c-a1ee-63ee06ab59a8"), true);
  for (const id of [null, 123, "", "pat"]) assert.equal(validIntroId(id), false);
});
