import { z } from "zod";
import { maxFeedPhotoAltLength, maxShareNoteLength, maxUpdateLength } from "./feed-types";

export class FeedError extends Error {}
const uuid = z.uuid();
export function feedId(value: unknown) {
  if (typeof value !== "string" || !uuid.safeParse(value).success) {
    throw new FeedError("Refresh the page and try again.");
  }
  return value.toLowerCase();
}

export function feedText(value: unknown, share: boolean, hasPhoto = false) {
  if ((share || hasPhoto) && value == null) return "";
  if (typeof value !== "string") throw new FeedError("Enter your update as text.");
  const body = value.replace(/\r\n?/g, "\n").trim();
  if (!share && !hasPhoto && !body) throw new FeedError("Write an update before posting.");
  const limit = share ? maxShareNoteLength : maxUpdateLength;
  if (body.length > limit) throw new FeedError(`Keep your ${share ? "note" : "update"} within ${limit} characters.`);
  if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u.test(body)) throw new FeedError("Remove the unsupported control characters.");
  return body;
}

export function feedPhotoAlt(value: unknown, hasPhoto: boolean) {
  if (value == null || value === "") return null;
  if (typeof value !== "string") throw new FeedError("Enter your photo description as text.");
  const alt = value.trim();
  if (!alt) return null;
  if (!hasPhoto) throw new FeedError("Attach a photo to add a photo description.");
  if (alt.length > maxFeedPhotoAltLength || /[\u0000-\u001f\u007f]/u.test(alt)) {
    throw new FeedError(`Keep the photo description to one line and ${maxFeedPhotoAltLength} characters.`);
  }
  return alt;
}

// Preserve Postgres's microsecond timestamp. Equal timestamps can occur across both tables.
export type FeedCursor = { stamp: string; rank: number; id: string };
export function encodeFeedCursor(cursor: FeedCursor) {
  return [cursor.stamp, cursor.rank, cursor.id].join("~");
}
export function parseFeedCursor(value?: string): FeedCursor | null {
  if (!value || value.length > 80) return null;
  const [stamp, rank, id, extra] = value.split("~");
  if (extra !== undefined || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{6}Z$/.test(stamp)
      || (rank !== "0" && rank !== "1") || !uuid.safeParse(id).success) return null;
  const date = new Date(stamp);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 23) !== stamp.slice(0, 23)
      || stamp.startsWith("0000")) return null;
  return { stamp, rank: Number(rank), id: id.toLowerCase() };
}
