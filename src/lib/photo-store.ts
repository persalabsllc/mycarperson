import "server-only";
import { createHash } from "node:crypto";
import type { TransactionSql } from "postgres";
import { database } from "./database";

export async function savePhoto(bytes: Buffer, sql: TransactionSql) {
  const id = createHash("sha256").update(bytes).digest("hex");
  await sql`INSERT INTO mcp_photos (digest, jpeg) VALUES (${id}, ${bytes}) ON CONFLICT DO NOTHING`;
  return "/photo/" + id;
}

export async function publishedPhoto(id: string): Promise<Buffer | null> {
  if (!/^[a-f0-9]{64}$/.test(id)) return null;
  const sql = await database();
  const [row] = await sql<{ jpeg: Buffer }[]>`
    SELECT jpeg FROM mcp_photos WHERE digest = ${id}
    AND EXISTS (SELECT 1 FROM mcp_records WHERE collection = 'profiles' AND document->>'photo' = ${"/photo/" + id})`;
  return row?.jpeg ?? null;
}
