import test from "node:test";
import assert from "node:assert/strict";
import { detachedJobs, hasSecret, secretPair, requireRecommendationAction, recommendationText } from "../src/lib/recommendation-workflow";
import type { WorkPosition } from "../src/lib/work-history";

const job: WorkPosition = { id: "one", company: "Coastal Auto", title: "Sales Manager", start: "2023-01",
  end: "", current: true, description: "" };
const pending = { owner:false, author:true, isWithdrawalLink:false, attached:true, state:"pending" as const, currentRevision:"v1" };

test("job recommendations stay with a specific stint; removal and material changes detach", () => {
  for (const changes of [{ title: "  Sales   MANAGER" }, { company: "Coastal AUTO " }, { description:"Different description" }, { current:false,end:"2025-08" }])
    assert.deepEqual(detachedJobs([job],[{...job,...changes}]), []);
  for (const changes of [{ id:"two" }, { start:"2020-01" }, { title:"Director" }, { company:"Other Auto" }])
    assert.deepEqual(detachedJobs([job],[{...job,...changes}]), ["one"]);
  assert.deepEqual(detachedJobs([job],[]), ["one"]);
});

test("only the contributor can submit, and only the owner chooses visibility after submission", () => {
  requireRecommendationAction("submit","v1",pending);
  assert.throws(() => requireRecommendationAction("submit","v1",{...pending,owner:true,author:false}));
  assert.throws(() => requireRecommendationAction("submit","old",pending));
  assert.throws(() => requireRecommendationAction("submit","v1",{...pending,state:"expired"}));
  assert.throws(() => requireRecommendationAction("show","v1",{...pending,owner:true,author:false}));
  assert.throws(() => requireRecommendationAction("hide","v1",{...pending,state:"submitted"}));
  const received = {...pending,owner:true,author:false,state:"submitted" as const};
  requireRecommendationAction("show","v1",received);
  requireRecommendationAction("hide","v1",received);
  assert.throws(() => requireRecommendationAction("show","v1",{...received,attached:false}));
});

test("withdrawal capability differs from the invitation and works after a job is archived", () => {
  const invite=secretPair(),receipt=secretPair();
  assert.equal(hasSecret(invite.secret, invite.digest),true);
  assert.equal(hasSecret(invite.secret, receipt.digest),false);
  assert.equal(hasSecret("",invite.digest),false);
  requireRecommendationAction("withdraw","",{...pending,isWithdrawalLink:true,attached:false,state:"submitted"});
  assert.throws(() => requireRecommendationAction("withdraw","v1",{...pending,owner:true,author:false,state:"submitted"}));
  assert.equal(recommendationText("  Team leader  ","Your role",2,120),"Team leader");
  assert.throws(() => recommendationText("short","Recommendation",20,1800));
});
