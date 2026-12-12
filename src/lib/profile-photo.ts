import sharp from "sharp";

const jpegPrefix = "data:image/jpeg;base64,";

export async function normalizePhoto(input: unknown): Promise<Buffer> {
  if (
    typeof input !== "string" ||
    input.length > 128_000 ||
    !input.startsWith(jpegPrefix)
  ) {
    throw new Error("Invalid photo");
  }
  const payload = input.slice(jpegPrefix.length);
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(payload)) throw new Error("Invalid photo");
  const bytes = Buffer.from(payload, "base64");
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes[2] !== 0xff)
    throw new Error("Invalid photo");
  const image = sharp(bytes, {
    limitInputPixels: 512 * 512,
    failOn: "warning",
  });
  const metadata = await image.metadata();
  if (
    metadata.format !== "jpeg" ||
    !metadata.width ||
    !metadata.height ||
    metadata.width > 512 ||
    metadata.height > 512
  )
    throw new Error("Invalid photo");
  return image
    .rotate()
    .resize(288, 288, { fit: "cover" })
    .jpeg({ quality: 76 })
    .toBuffer();
}
