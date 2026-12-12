import assert from "node:assert/strict";
import test from "node:test";
import sharp from "sharp";
import { normalizePhoto } from "../src/lib/profile-photo";

async function samplePhoto(width: number, height: number) {
  const bytes = await sharp({
    create: { width, height, channels: 3, background: "#955533" },
  })
    .withExif({ IFD0: { Artist: "Test camera owner" } })
    .jpeg()
    .toBuffer();
  return "data:image/jpeg;base64," + bytes.toString("base64");
}

test("public photos are square JPEGs without camera metadata", async () => {
  const data = await normalizePhoto(await samplePhoto(200, 150));
  const image = await sharp(data).metadata();
  assert.deepEqual(
    [image.format, image.width, image.height],
    ["jpeg", 288, 288],
  );
  assert.equal(image.exif, undefined);
});

test("the server rejects corrupted or oversized photos", async () => {
  await assert.rejects(normalizePhoto("data:image/jpeg;base64,AAAA"));
  await assert.rejects(normalizePhoto(await samplePhoto(513, 50)));
});
