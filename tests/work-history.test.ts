import assert from "node:assert/strict";
import test from "node:test";
import { emptyDraft, parseDraft } from "../src/lib/draft";
import { workHistorySchema, workTimeline, type WorkPosition } from "../src/lib/work-history";

const profile = {
  ...emptyDraft, name: "Test Member", slug: "test-member", dealership: "Coastal Auto",
  city: "Kinston", headline: "Find your next vehicle.",
};
const current: WorkPosition = {
  id: "ad98dc36-70d5-4162-922f-3cc270f41b0b",
  title: profile.role, company: profile.dealership, start: "2024-03", end: "", current: true,
  description: "Helping customers across three brands.",
};
const earlier: WorkPosition = {
  ...current, id: "30dab25e-2ba6-44e9-b754-7a8d49620692", current: false,
  start: "2013-02", end: "2019-05", description: "",
};
test("legacy profiles keep the existing current workplace, and their original backups import", () => {
  const { workHistory: _ignored, ...legacy } = profile;
  const imported = parseDraft(JSON.stringify(legacy));
  assert.ok(imported);
  assert.equal(imported.workHistory, undefined);
  assert.deepEqual(workTimeline(imported), [{ title: profile.role, company: profile.dealership, dates: "Current workplace" }]);
});
test("saved positions round trip, keep repeat employers, and replace the primary current placeholder", () => {
  const history = [earlier, { ...current, company: "COASTAL AUTO" }];
  const imported = parseDraft(JSON.stringify({ ...profile, workHistory: history }));
  assert.ok(imported);
  assert.deepEqual(imported.workHistory, history);
  assert.deepEqual(workTimeline(imported).map(row => [row.id, row.dates]), [
    [current.id, "Mar 2024 – Present"], [earlier.id, "Feb 2013 – May 2019"],
  ]);
  assert.equal(workTimeline(imported)[0].description, current.description);
  assert.deepEqual(workTimeline({ ...profile, workHistory: [earlier] }).map(row => row.dates),
    ["Current workplace", "Feb 2013 – May 2019"]);
});
test("work history validates month ranges, current position, unique entries and field lengths", () => {
  for (const changes of [
    { title: "" }, { company: " " }, { start: "2024-13" }, { start: "2024" },
    { current: false, end: "" }, { end: "2024-04" }, { current: false, end: "2023-12" },
    { description: "a".repeat(601) },
  ]) assert.equal(workHistorySchema.safeParse([{ ...current, ...changes }]).success, false, JSON.stringify(changes));
  assert.equal(workHistorySchema.safeParse([current, { ...earlier, id: current.id }]).success, false);
  assert.equal(workHistorySchema.safeParse([current, { ...current, id: earlier.id, company: " COASTAL AUTO " }]).success, false);
  assert.equal(workHistorySchema.safeParse([{ ...earlier, end: earlier.start }]).success, true);
  assert.equal(workHistorySchema.safeParse([current, earlier]).success, true);
});
