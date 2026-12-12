import assert from "node:assert/strict";
import test from "node:test";
import { pilotCohort } from "../src/lib/pilot-cohort";

test("moderator pilot defaults to the first twenty and explicit cohorts stay bounded", () => {
  assert.deepEqual(pilotCohort(), {handles: null, invalid: false});
  assert.deepEqual(pilotCohort(" AppLE ,apple,pilot-store "), {handles: ["apple","pilot-store"], invalid:false});
  for (const bad of ["apple,", "a/b", "admin@example.net", Array.from({length:21},(_,i)=>"member-"+i).join(",")]) {
    assert.deepEqual(pilotCohort(bad), {handles: [], invalid:true});
  }
});
