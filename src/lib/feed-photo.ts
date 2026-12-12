import { createHash } from "node:crypto";
import sharp from "sharp";
import { feedPhotoEdge, feedPhotoUploadBytes } from "./feed-photo-limits";
import { FeedError } from "./feed-validation";

export type PreparedFeedPhoto = { digest: string; bytes: Buffer };

function inputFormat(bytes: Buffer) {
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "jpeg";
  if (bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return "png";
  if (bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP") return "webp";
  return null;
}

export async function prepareFeedPhoto(file: Blob): Promise<PreparedFeedPhoto> {
  if (!(file instanceof Blob) || !file.size || file.size > feedPhotoUploadBytes)
    throw new FeedError("The photo is too large or empty. Choose it again to resize it.");
  const bytes = Buffer.from(await file.arrayBuffer());
  const format = inputFormat(bytes);
  if (!format || (file.type && file.type !== "image/" + format))
    throw new FeedError("Choose a JPG, PNG, or WebP photo.");
  try {
    const image = sharp(bytes, { limitInputPixels: 24_000_000, failOn: "warning" });
    const meta = await image.metadata();
    if (meta.format !== format || (meta.pages ?? 1) !== 1 || !meta.width || !meta.height ||
        meta.width > 8192 || meta.height > 8192 || meta.width * meta.height > 24_000_000) throw new Error();
    // No keepMetadata/withMetadata call: neither camera metadata nor GPS leaves this boundary.
    async function encode(edge: number, quality: number) {
      return image.clone().rotate().resize(edge, edge, { fit: "inside", withoutEnlargement: true })
        .flatten({ background: "#fff" }).jpeg({ quality }).toBuffer();
    }
    let output = await encode(feedPhotoEdge, 79);
    if (output.length > 650000) output = await encode(1200, 65);
    if (output.length > 650000) throw new Error();
    return { bytes: output, digest: createHash("sha256").update(output).digest("hex") };
  } catch {
    throw new FeedError("This photo could not be processed. Try another JPG, PNG, or WebP.");
  }
}
