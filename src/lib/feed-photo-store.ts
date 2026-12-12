import "server-only";
import type { TransactionSql } from "postgres";
import { z } from "zod";
import { getCurrentAccount } from "./auth";
import { database } from "./database";
import type { PreparedFeedPhoto } from "./feed-photo";

export async function attachFeedPhoto(tx: TransactionSql, postId: string, photo: PreparedFeedPhoto) {
  await tx`INSERT INTO mcp_feed_photos(post_id,jpeg) VALUES (${postId},${photo.bytes})`;
}

export async function removeFeedPhoto(tx: TransactionSql, postId: string) {
  await tx`DELETE FROM mcp_feed_photos WHERE post_id=${postId}`;
}

const uuid = z.uuid();

export async function readFeedPhoto(postId: string): Promise<Buffer | null> {
  if (!uuid.safeParse(postId).success) return null;
  const viewer = await getCurrentAccount();
  if (!viewer) return null;
  const sql = await database();
  const [photo] = await sql<{ jpeg: Buffer }[]>`
    SELECT media.jpeg FROM mcp_feed_photos media JOIN mcp_feed_items item ON item.id=media.post_id
    JOIN mcp_records author ON author.collection='profiles' AND author.record_key=item.author_id
    JOIN mcp_records member ON member.collection='profiles' AND member.record_key=${viewer.id}
    WHERE media.post_id=${postId} AND item.kind='update' AND item.deleted_at IS NULL AND item.photo_digest IS NOT NULL
      AND (item.author_id=member.record_key OR EXISTS (
        SELECT 1 FROM mcp_connections c
        WHERE c.pair_key=least(item.author_id COLLATE "C",member.record_key COLLATE "C")||':'||
                         greatest(item.author_id COLLATE "C",member.record_key COLLATE "C")
          AND c.status='connected'
      ))`;
  return photo?.jpeg ?? null;
}
