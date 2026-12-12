import "server-only";
import { randomUUID } from "node:crypto";
import type { TransactionSql } from "postgres";
import { getCurrentAccount } from "./auth";
import { database } from "./database";
import { withWriteTransaction } from "./store";
import { feedAudience } from "./feed-audience";
import {
  validateRoomAttachment,
  type RoomAttachment,
} from "./break-room-media";
import { BreakRoomError, type RoomPost } from "./break-room-types";
import { isRoomId, requireRoomId, roomBody } from "./break-room-validation";

const pageSize = 40;

async function checkMember(tx: TransactionSql, actor: string, roomId: string) {
  const [member] =
    await tx`SELECT 1 FROM mcp_break_room_members WHERE room_id=${roomId} AND account_id=${actor}`;
  if (!member) throw new BreakRoomError("This room is unavailable.");
}

// Both the person sharing and the person reading must still be allowed to see the original.
// Job cards include published listing fields only; private applicant responses are never joined.
function feedShare(tx: TransactionSql, actor: string) {
  return tx`SELECT a.id,jsonb_build_object(
    'kind','post','title',(author.document->'draft'->>'name') || ' shared a post',
    'url','/'||(author.document->>'handle')||'?tab=feed#feed',
    'body',concat_ws(E'\\n',nullif(a.body,''),nullif(original.body,''),nullif(job.title,'')),
    'photo',CASE WHEN media.photo_digest IS NOT NULL THEN '/api/feed/photos/'||media.id
                 WHEN original.photo_digest IS NOT NULL THEN '/api/feed/photos/'||original.id END,
    'photoAlt',coalesce(media.photo_alt,original.photo_alt)
  ) AS card
  FROM mcp_feed_activities a
  JOIN mcp_records author ON author.collection='profiles' AND author.record_key=a.author_id
  LEFT JOIN mcp_feed_items media ON media.id=a.id AND a.kind='update'
  LEFT JOIN mcp_feed_items original ON original.id=a.original_id
  LEFT JOIN mcp_jobs job ON job.id=a.job_id AND job.status='open'
  WHERE p.kind='post' AND a.id=p.target_id AND a.rank=0
    AND ${feedAudience(tx, tx`${actor}::text`)} AND ${feedAudience(tx, tx`p.author_id`)}`;
}

export async function selectRoomPosts(
  tx: TransactionSql,
  actor: string,
  roomId: string,
  before?: string,
) {
  const boundary = before
    ? tx`AND seq<(SELECT seq FROM mcp_break_room_posts boundary
    WHERE boundary.room_id=${roomId} AND boundary.id=${before})`
    : tx``;
  const rows = await tx<(RoomPost & { stamp: Date })[]>`WITH page AS (
    SELECT * FROM mcp_break_room_posts WHERE room_id=${roomId} ${boundary}
    ORDER BY seq DESC LIMIT ${pageSize + 1})
    SELECT p.id,p.created_at AS stamp,p.body,
      jsonb_build_object('handle',u.document->>'handle','name',u.document->'draft'->>'name') AS author,
      CASE WHEN f.post_id IS NOT NULL THEN jsonb_build_object(
        'name',f.filename,'mime',f.mime,'url','/api/break-rooms/media/'||p.id) END AS attachment,
      CASE WHEN p.kind='post' THEN coalesce(activity.card,'{"kind":"unavailable"}'::jsonb)
           WHEN p.kind='job' AND j.id IS NOT NULL THEN jsonb_build_object('kind','job','title',j.title,
              'body',concat_ws(' · ',j.dealership,j.location),'url','/account/careers/'||j.id)
           WHEN p.kind='job' THEN '{"kind":"unavailable"}'::jsonb END AS shared
    FROM page p JOIN mcp_break_room_members own ON own.room_id=p.room_id AND own.account_id=${actor}
    JOIN mcp_records u ON u.collection='profiles' AND u.record_key=p.author_id
    LEFT JOIN mcp_break_room_media f ON f.post_id=p.id
    LEFT JOIN LATERAL (${feedShare(tx, actor)}) activity ON true
    LEFT JOIN mcp_jobs j ON p.kind='job' AND j.id=p.target_id AND j.status='open'
      AND EXISTS (SELECT 1 FROM mcp_records jp WHERE jp.collection='profiles' AND jp.record_key=j.owner_id)
    ORDER BY p.seq DESC`;
  const posts = rows
    .slice(0, pageSize)
    .reverse()
    .map(({ id, author, stamp, body, attachment, shared }) => ({
      id,
      author,
      createdAt: stamp.toISOString(),
      body,
      attachment,
      shared,
    }));
  return { posts, olderCursor: rows.length > pageSize ? posts[0].id : null };
}

type Publication = {
  kind: "message" | "job" | "post";
  body: string;
  target: string | null;
  file: RoomAttachment | null;
};

async function savePost(
  actor: string,
  roomId: string,
  clientId: string,
  post: Publication,
) {
  return withWriteTransaction(async (tx) => {
    await checkMember(tx, actor, roomId);
    const [prior] =
      await tx`SELECT p.id FROM mcp_break_room_posts p LEFT JOIN mcp_break_room_media f ON f.post_id=p.id
      WHERE p.author_id=${actor} AND p.client_id=${clientId} AND p.room_id=${roomId} AND p.kind=${post.kind}
        AND p.body=${post.body} AND p.target_id IS NOT DISTINCT FROM ${post.target}::uuid
        AND f.filename IS NOT DISTINCT FROM ${post.file?.filename ?? null}::text
        AND f.bytes IS NOT DISTINCT FROM ${post.file?.bytes ?? null}::bytea`;
    if (prior) return prior.id as string;
    if (post.kind === "post") {
      const [available] =
        await tx`SELECT 1 FROM mcp_feed_activities a WHERE a.rank=0 AND a.id=${post.target}
        AND ${feedAudience(tx, tx`${actor}::text`)}`;
      if (!available)
        throw new BreakRoomError("This feed post is unavailable to share.");
    } else if (post.kind === "job") {
      const [available] =
        await tx`SELECT 1 FROM mcp_jobs j JOIN mcp_records p ON p.collection='profiles' AND p.record_key=j.owner_id
        WHERE j.id=${post.target} AND j.status='open'`;
      if (!available)
        throw new BreakRoomError("This opening is no longer available.");
    }
    const [rate] =
      await tx`SELECT count(*) FILTER (WHERE p.created_at>now()-interval '1 minute')::int AS recent,
      coalesce(sum(octet_length(f.bytes)),0)::bigint AS media_bytes FROM mcp_break_room_posts p
      LEFT JOIN mcp_break_room_media f ON f.post_id=p.id
      WHERE p.author_id=${actor} AND p.created_at>now()-interval '1 day'`;
    if (
      rate.recent >= 40 ||
      (post.file &&
        Number(rate.media_bytes) + post.file.bytes.length > 32 * 1024 * 1024)
    )
      throw new BreakRoomError(
        "You’ve reached the room posting limit. Try again later.",
      );
    const id = randomUUID();
    const inserted =
      await tx`INSERT INTO mcp_break_room_posts(id,room_id,author_id,client_id,kind,body,target_id)
      VALUES(${id},${roomId},${actor},${clientId},${post.kind},${post.body},${post.target})
      ON CONFLICT(author_id,client_id) DO NOTHING RETURNING id`;
    if (!inserted.length)
      throw new BreakRoomError(
        "This draft was already used. Start another message.",
      );
    if (post.file)
      await tx`INSERT INTO mcp_break_room_media(post_id,filename,mime,bytes)
      VALUES(${id},${post.file.filename},${post.file.mime},${post.file.bytes})`;
    return id;
  });
}

export async function postToRoom(
  actor: string,
  roomId: string,
  clientId: string,
  text: string,
  file?: File | null,
) {
  const id = requireRoomId(roomId),
    request = requireRoomId(clientId);
  const body = roomBody(text, !!file);
  if (file) {
    // Reject the upload before decoding untrusted images; savePost rechecks membership at commit.
    const sql = await database();
    const [member] =
      await sql`SELECT 1 FROM mcp_break_room_members WHERE room_id=${id} AND account_id=${actor}`;
    if (!member) throw new BreakRoomError("This room is unavailable.");
  }
  const attachment = file ? await validateRoomAttachment(file) : null;
  return savePost(actor, id, request, {
    kind: "message",
    body,
    target: null,
    file: attachment,
  });
}

export async function shareToRoom(
  actor: string,
  roomId: string,
  clientId: string,
  kind: "post" | "job",
  targetId: string,
) {
  if (kind !== "post" && kind !== "job")
    throw new BreakRoomError("Choose a feed post or a job opening.");
  return savePost(actor, requireRoomId(roomId), requireRoomId(clientId), {
    kind,
    body: "",
    target: requireRoomId(targetId),
    file: null,
  });
}

export async function getRoomMedia(
  postId: string,
): Promise<RoomAttachment | null> {
  if (!isRoomId(postId)) return null;
  const viewer = await getCurrentAccount();
  if (!viewer) return null;
  const sql = await database();
  const [file] = await sql<
    RoomAttachment[]
  >`SELECT f.filename,f.mime,f.bytes FROM mcp_break_room_media f
    JOIN mcp_break_room_posts p ON p.id=f.post_id
    JOIN mcp_break_room_members m ON m.room_id=p.room_id AND m.account_id=${viewer.id}
    WHERE p.id=${postId}`;
  return file ?? null;
}
