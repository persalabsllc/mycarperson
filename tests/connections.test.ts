import test from "node:test";
import assert from "node:assert/strict";
import { day, decideConnection, pairKey, relationshipTo } from "../src/lib/connection-workflow";
import type { Connection } from "../src/lib/connection-types";

const pending: Connection = { sender: "a", recipient: "b", status: "pending", revision: "original", changedAt: 100 };

test("repeated requests are idempotent and crossed requests establish one mutual connection", () => {
  assert.equal(pairKey("a","b"), pairKey("b","a"));
  assert.equal(decideConnection("a","b","request","",null,101).change, "request");
  assert.equal(decideConnection("a","b","request","",pending,102).change, "none");
  assert.equal(decideConnection("b","a","request","",pending,102).change, "accept");
  assert.equal(decideConnection("a","b","request","",{...pending,status:"connected"},103).change, "none");
  assert.throws(() => decideConnection("a","a","request","",null,101));
});

test("only the recipient may accept or decline; only the sender may cancel", () => {
  assert.equal(relationshipTo("a",pending),"outgoing");
  assert.equal(relationshipTo("b",pending),"incoming");
  assert.equal(relationshipTo("outsider",pending),"none");
  assert.equal(decideConnection("b","a","accept","original",pending,101).change, "accept");
  assert.equal(decideConnection("b","a","decline","original",pending,101).change, "decline");
  assert.equal(decideConnection("a","b","cancel","original",pending,101).change, "remove");
  assert.throws(() => decideConnection("a","b","accept","original",pending,101));
  assert.throws(() => decideConnection("a","b","decline","original",pending,101));
  assert.throws(() => decideConnection("b","a","cancel","original",pending,101));
  assert.throws(() => decideConnection("outsider","b","accept","original",pending,101));
  assert.throws(() => decideConnection("b","a","accept","older request",pending,101));
});

test("accepted connections can be removed by either side, and stale cancellation cannot disconnect members", () => {
  const edge: Connection = {...pending,status:"connected",revision:"connected"};
  assert.equal(decideConnection("a","b","disconnect","connected",edge,101).change, "remove");
  assert.equal(decideConnection("b","a","disconnect","connected",edge,101).change, "remove");
  assert.throws(() => decideConnection("a","b","cancel","original",edge,101));
  assert.throws(() => decideConnection("a","b","disconnect","old connection",edge,101));
  assert.equal(decideConnection("a","b","disconnect","connected",null,101).change, "none");
});

test("declining ends the pending request and limits repeat contact from the same sender", () => {
  const edge: Connection = {...pending,status:"declined",revision:"declined"};
  assert.equal(relationshipTo("a",edge),"none");
  assert.throws(() => decideConnection("a","b","request","",edge,edge.changedAt + day));
  assert.equal(decideConnection("b","a","request","",edge,edge.changedAt + day).change,"request");
  assert.equal(decideConnection("a","b","request","",edge,edge.changedAt + 30 * day).change,"request");
});
