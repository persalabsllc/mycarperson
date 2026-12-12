import assert from "node:assert/strict";
import test from "node:test";
import { careerText, expectRevision, isJobId, parseJob, parseResponseStatus } from "../src/lib/career-validation";

const opening = {
  title: "Service advisor", dealership: "River Motors", department: "Service", location: "Kinston, NC",
  payPlan: "$24 hourly plus team bonus", schedule: "Four ten-hour shifts",
  brands: "", description: "Work with technicians and customers throughout their service visit.",
};

test("openings require a recognizable department, a pay plan and dealership details", () => {
  assert.deepEqual(parseJob({ ...opening, title: " Service advisor  " }), opening);
  for (const invalid of [{ title: "" }, { department: "Unlisted" }, { location: "x" }, { dealership: "\n" },
    { payPlan: "" }, { schedule: "a".repeat(301) }, { brands: "a".repeat(181) }, { description: "\0".repeat(20) }]) {
    assert.throws(() => parseJob({ ...opening, ...invalid }));
  }
});

test("multi-line descriptions and private notes preserve paragraphs and character limits", () => {
  assert.equal(careerText("  My first line.\r\nAnother line.  ", "note", 10, 3000, true), "My first line.\nAnother line.");
  for (const input of [new Blob(), undefined, 123, "Hi", "a".repeat(3001), "a".repeat(10) + "\u0000"]) {
    assert.throws(() => careerText(input, "note", 10, 3000, true));
  }
  assert.throws(() => parseJob({ ...opening, title: "Line one\nLine two" }));
  assert.throws(() => parseResponseStatus("withdrawn"));
  assert.equal(parseResponseStatus("reviewing"), "reviewing");
});

test("edit and review tokens detect stale operations and job IDs must be UUIDs", () => {
  assert.doesNotThrow(() => expectRevision("", ""));
  assert.throws(() => expectRevision("", "newer"));
  assert.throws(() => expectRevision("older", "newer"));
  assert.equal(isJobId("d5be865d-9e77-4763-b83d-8276ff2049ef"), true);
  for (const value of ["", "kyle", "new", null, new Blob()]) assert.equal(isJobId(value), false);
});
