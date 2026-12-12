import assert from "node:assert/strict";
import test from "node:test";
import sharp from "sharp";
import { validateRoomAttachment } from "../src/lib/break-room-media";
import { roomBody, roomName } from "../src/lib/break-room-validation";
import { roomFileLimit } from "../src/lib/break-room-types";

test("room media preserves UTF-8 documents, sanitizes names and rejects disguised binary files", async () => {
  const doc = await validateRoomAttachment(
    new File(["part,price\nA23,25"], "../Parts list.csv", { type: "text/csv" }),
  );
  assert.equal(doc.filename, "Parts list.csv");
  assert.equal(doc.mime, "text/csv");
  assert.equal(doc.bytes.toString(), "part,price\nA23,25");
  await assert.rejects(
    validateRoomAttachment(new File([Uint8Array.of(0, 255, 4)], "hidden.txt")),
  );
  await assert.rejects(
    validateRoomAttachment(
      new File(["not a PDF"], "hidden.pdf", { type: "application/pdf" }),
    ),
  );
  await assert.rejects(
    validateRoomAttachment(
      new File(["<svg/>"], "image.svg", { type: "image/svg+xml" }),
    ),
  );
  await assert.rejects(
    validateRoomAttachment(
      new File([new Uint8Array(roomFileLimit + 1)], "big.txt"),
    ),
  );
  const pdf = await validateRoomAttachment(
    new File(["%PDF-1.7\n%%EOF"], "file.pdf", { type: "application/pdf" }),
  );
  assert.equal(pdf.mime, "application/pdf");
  const emoji = await validateRoomAttachment(
    new File(["hi"], "p" + "😃".repeat(70) + ".txt"),
  );
  assert.doesNotThrow(() => encodeURIComponent(emoji.filename));
});

test("room images are normalized to a fresh JPEG", async () => {
  const bytes = await sharp({
    create: { width: 2, height: 1, channels: 3, background: "#ee2040" },
  })
    .png()
    .toBuffer();
  const result = await validateRoomAttachment(
    new File([new Uint8Array(bytes)], "delivery.png", { type: "image/png" }),
  );
  assert.equal(result.filename, "delivery.jpg");
  assert.equal(result.mime, "image/jpeg");
  assert.equal((await sharp(result.bytes).metadata()).format, "jpeg");
  await assert.rejects(
    validateRoomAttachment(
      new File(["bogus"], "delivery.png", { type: "image/png" }),
    ),
  );
});

test("room name and message bounds preserve intentional line breaks", () => {
  assert.equal(roomBody(" Two\r\nlines ", false), "Two\nlines");
  assert.equal(roomBody("", true), "");
  assert.throws(() => roomBody("", false));
  assert.throws(() => roomBody("a".repeat(4001), false));
  assert.throws(() => roomName("Team\nNotices"));
  assert.equal(roomName(" Service advisors "), "Service advisors");
});
