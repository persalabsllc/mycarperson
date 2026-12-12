import { extname } from "node:path";
import { prepareFeedPhoto } from "./feed-photo";
import {
  BreakRoomError,
  roomFileLimit,
  roomPhotoLimit,
} from "./break-room-types";

export interface RoomAttachment {
  filename: string;
  mime: string;
  bytes: Buffer;
}

export async function validateRoomAttachment(
  file: File,
): Promise<RoomAttachment> {
  if (!(file instanceof Blob) || !file.size || file.size > roomFileLimit) {
    throw new BreakRoomError("Choose a nonempty file up to 3 MB.");
  }
  const name = (file.name || "attachment")
    .normalize("NFC")
    .split(/[\\/]/)
    .at(-1)!
    .replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/gu, "")
    .trim();
  const ext = extname(name).toLowerCase();
  const stem = Array.from(
    name.slice(0, name.length - ext.length).trim() || "attachment",
  )
    .slice(0, 95)
    .join("")
    .toWellFormed();
  if (
    [".jpg", ".jpeg", ".webp", ".png"].includes(ext) ||
    file.type.startsWith("image/")
  ) {
    if (file.size > roomPhotoLimit)
      throw new BreakRoomError("Resize this photo before uploading.");
    try {
      const { bytes } = await prepareFeedPhoto(file);
      return { filename: stem + ".jpg", mime: "image/jpeg", bytes };
    } catch {
      throw new BreakRoomError("Choose a valid JPG, PNG, or WebP photo.");
    }
  }
  const bytes = Buffer.from(await file.arrayBuffer());
  if (
    ext === ".pdf" &&
    (file.type === "application/pdf" ||
      !file.type ||
      file.type === "application/octet-stream")
  ) {
    if (
      !/^%PDF-\d\.\d/.test(bytes.toString("ascii", 0, 8)) ||
      !bytes.subarray(-1024).includes(Buffer.from("%%EOF"))
    )
      throw new BreakRoomError("Choose a valid PDF file.");
    return { filename: stem + ".pdf", mime: "application/pdf", bytes };
  }
  if (ext === ".txt" || ext === ".csv") {
    let value: string;
    try {
      value = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    } catch {
      throw new BreakRoomError("Text and CSV files must use UTF-8 text.");
    }
    if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u.test(value))
      throw new BreakRoomError("Choose a plain text or CSV file.");
    return {
      filename: stem + ext,
      mime: ext === ".csv" ? "text/csv" : "text/plain",
      bytes,
    };
  }
  throw new BreakRoomError("Choose a JPG, PNG, WebP, PDF, TXT, or CSV file.");
}
