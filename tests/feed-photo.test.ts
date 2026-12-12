import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";
import sharp from "sharp";
import { prepareFeedPhoto } from "../src/lib/feed-photo";
import { feedPhotoUploadBytes } from "../src/lib/feed-photo-limits";

function upload(bytes: Buffer, type = "image/jpeg") {
  return new Blob([new Uint8Array(bytes)], { type });
}

test("feed photos are resized without cropping, auto-oriented and stripped of camera metadata", async () => {
  const input = await sharp({ create: { width: 2000, height: 600, channels: 3, background: "#ba610d" } })
    .withMetadata({orientation: 6}).withExif({IFD0: {Artist: "Camera user"}}).jpeg().toBuffer();
  const photo = await prepareFeedPhoto(upload(input));
  const meta = await sharp(photo.bytes).metadata();
  assert.deepEqual([meta.format, meta.width, meta.height], ["jpeg", 480, 1600]);
  assert.equal(meta.exif, undefined);
  assert.equal(meta.orientation, undefined);
  assert.equal(photo.digest, createHash("sha256").update(photo.bytes).digest("hex"));
  assert.equal((await prepareFeedPhoto(upload(input))).digest, photo.digest);
});

test("transparent PNG and WebP become one ordinary JPEG on a white background", async () => {
  for (const type of ["png", "webp"] as const) {
    const source = await sharp({ create: { width: 128, height: 96, channels: 4, background: "#00000000" } })
      .toFormat(type).toBuffer();
    const { bytes } = await prepareFeedPhoto(upload(source, "image/" + type));
    const metadata = await sharp(bytes).metadata();
    const raw = await sharp(bytes).raw().toBuffer();
    assert.deepEqual([metadata.format, metadata.width, metadata.height, metadata.hasAlpha], ["jpeg", 128, 96, false]);
    assert.deepEqual([...raw.subarray(0, 3)], [255, 255, 255]);
    assert.ok(bytes.length <= 650000);
  }
});

test("feed photos reject invalid input, unsupported media, metadata mismatches, and byte/pixel limits", async () => {
  const image = await sharp({ create: { width: 30, height: 20, channels: 3, background: "red" } }).jpeg().toBuffer();
  const tooWide = await sharp({ create: { width: 8193, height: 5, channels: 3, background: "white" } }).png().toBuffer();
  for (const file of [
    new Blob(), upload(Buffer.alloc(feedPhotoUploadBytes + 1)), upload(Buffer.from("<svg/>"), "image/svg+xml"),
    upload(image, "image/png"), upload(image.subarray(0, 30)), upload(tooWide, "image/png"),
  ]) await assert.rejects(prepareFeedPhoto(file));
});
