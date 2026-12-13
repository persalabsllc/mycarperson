import test from "node:test";
import assert from "node:assert/strict";
import QRCode from "qrcode";
import { insertSheet, kitReference, tentSheet } from "../src/lib/desk-tent-artwork";

const batch = { id: "c782a04c-10eb-492b-bbca-65116b3cde3c", label: "January mailing" };
const origin = "https://mycarperson.vercel.app";
const kit = {
  code: "abcdefghijklmnopqrstuvwxyz".slice(0, 24),
  position: 9,
  claimCode: "1234-ABCD-5678-EFGH-ABCD-5678-EFGH-1234",
};

function matchesQr(svg: string, url: string) {
  const matrix = QRCode.create(url, { errorCorrectionLevel: "M" }).modules;
  const qr = svg.match(/shape-rendering="crispEdges" d="([^"]+)"/)![1];
  const printed = new Set<string>();
  for (const run of qr.matchAll(/M(\d+) (\d+)h(\d+)v1H(\d+)z/g)) {
    const [, x, y, length, end] = run;
    assert.equal(end, x);
    for (let dx = 0; dx < Number(length); dx++) printed.add(`${Number(y)-4},${Number(x)-4+dx}`);
  }
  for (let y = 0; y < matrix.size; y++) for (let x = 0; x < matrix.size; x++) {
    assert.equal(printed.has(`${y},${x}`), Boolean(matrix.get(y, x)));
  }
}

test("public and private QR artwork resolves to the right public and fragment-only private destinations", () => {
  const svg = tentSheet(batch, kit, origin);
  assert.equal(svg.split('href="#qr-9"').length - 1, 2);
  assert.ok(svg.includes('viewBox="0 0 612 792"'));
  assert.ok(!svg.includes("1234-ABCD-5678-EFGH") && !svg.includes("#activate"));
  const publicUrl = origin + "/t/" + kit.code;
  matchesQr(svg, publicUrl);
  const insert = insertSheet(batch, [kit], origin);
  matchesQr(insert, publicUrl + "#activate=" + kit.claimCode.replaceAll("-", ""));
  assert.ok(insert.includes("1234-ABCD-5678-EFGH") && insert.includes("ABCD-5678-EFGH-1234"));
  assert.ok(insert.includes("/t/" + kit.code));
  assert.ok(svg.includes(kitReference(batch, kit.position)));
  assert.ok(insert.includes(kitReference(batch, kit.position)));
});

test("private print sheets accept at most four complete private inserts", () => {
  assert.throws(() => insertSheet(batch, [], origin));
  assert.throws(() => insertSheet(batch, Array(5).fill(kit), origin));
  assert.throws(() => insertSheet(batch, [{...kit, claimCode: null}], origin));
});
