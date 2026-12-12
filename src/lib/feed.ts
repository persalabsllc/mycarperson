import "server-only";
import { randomUUID } from "node:crypto";
import type { TransactionSql } from "postgres";
import { getCurrentAccount } from "./auth";
import { database } from "./database";
import type { PreparedFeedPhoto } from "./feed-photo";
import { attachFeedPhoto, removeFeedPhoto } from "./feed-photo-store";
import { feedPageSize, type FeedItem, type FeedPage } from "./feed-types";
import { encodeFeedCursor, FeedError, feedId, feedPhotoAlt, feedText, parseFeedCursor } from "./feed-validation";
import { withWriteTransaction } from "./store";

type FeedRow = FeedItem & { stamp: string; rank: number; published: boolean; allowed: boolean };

export async function getNetworkFeed(before?: string): Promise<FeedPage> {
  const member = await getCurrentAccount();
  return member ? getFeedForMember(member.id, before) : { viewer: "guest", items: [], nextCursor: null };
}

export async function getProfileFeed(handle: string, before?: string): Promise<FeedPage> {
  const member = await getCurrentAccount();
  if (!member) return { viewer: "guest", items: [], nextCursor: null };
  if (!handle) return { viewer: "unconnected", items: [], nextCursor: null };
  return getFeedForMember(member.id, before, handle);
}

export async function getFeedForMember(memberId: string, before?: string, profileHandle?: string): Promise<FeedPage> {
  const sql = await database();
  const cursor = parseFeedCursor(before);
  const limit = feedPageSize + 1;
  const profileFilter = profileHandle === undefined ? sql`` : sql`AND p.document->>'handle'=${profileHandle}`;
  // Each source seeks directly past the cursor. Rank distinguishes a job and an update
  // even if they have identical timestamps and UUIDs.
  const postBoundary = cursor ? sql`AND (f.created_at,0,f.id) < (${cursor.stamp}::timestamptz,${cursor.rank}::int,${cursor.id}::uuid)` : sql``;
  const jobBoundary = cursor ? sql`AND (j.created_at,1,j.id) < (${cursor.stamp}::timestamptz,${cursor.rank}::int,${cursor.id}::uuid)` : sql``;
  const rows = await sql<FeedRow[]>`
    WITH viewer AS (
      SELECT record_key AS id FROM mcp_records WHERE collection='profiles' AND record_key=${memberId}
    ), eligible AS MATERIALIZED (
      SELECT id FROM viewer UNION ALL
      SELECT recipient FROM mcp_connections JOIN viewer ON sender=viewer.id WHERE status='connected' UNION ALL
      SELECT sender FROM mcp_connections JOIN viewer ON recipient=viewer.id WHERE status='connected'
    ), authors AS (
      SELECT eligible.id FROM eligible JOIN mcp_records p
        ON p.collection='profiles' AND p.record_key=eligible.id ${profileFilter}
    ), page AS (
      SELECT activity.* FROM authors member CROSS JOIN LATERAL (
        (SELECT f.id, f.kind, f.author_id, f.body, f.created_at, 0 AS rank, f.job_id, f.original_id
         FROM mcp_feed_items f
         LEFT JOIN mcp_jobs j ON j.id=f.job_id AND j.status='open'
         LEFT JOIN mcp_feed_items original ON original.id=f.original_id AND original.kind='update' AND original.deleted_at IS NULL
         WHERE f.author_id=member.id AND f.deleted_at IS NULL ${postBoundary}
         AND (f.job_id IS NULL OR (j.id IS NOT NULL AND EXISTS (
           SELECT 1 FROM mcp_records WHERE collection='profiles' AND record_key=j.owner_id)))
         AND (f.original_id IS NULL OR (
           original.author_id IN (SELECT id FROM eligible)
           AND EXISTS (SELECT 1 FROM mcp_records WHERE collection='profiles' AND record_key=original.author_id)
           AND EXISTS (SELECT 1 FROM mcp_connections c WHERE c.status='connected'
             AND c.pair_key=least(f.author_id COLLATE "C",original.author_id COLLATE "C")||':'||greatest(f.author_id COLLATE "C",original.author_id COLLATE "C"))
         ))
         ORDER BY f.created_at DESC,f.id DESC LIMIT ${limit})
        UNION ALL
        (SELECT j.id, 'job', j.owner_id, '', j.created_at, 1, j.id, NULL::uuid
         FROM mcp_jobs j WHERE j.owner_id=member.id AND j.status='open' ${jobBoundary}
         ORDER BY j.created_at DESC,j.id DESC LIMIT ${limit})
      ) activity
      ORDER BY activity.created_at DESC,activity.rank DESC,activity.id DESC LIMIT ${limit}
    ), cards AS (
      SELECT p.id,p.kind,p.body AS text,p.rank,p.created_at AS "createdAt",
        to_char(p.created_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS stamp,
        p.author_id=${memberId} AS mine,
        CASE WHEN media.photo_digest IS NOT NULL THEN '/api/feed/photos/'||p.id END AS photo,
        media.photo_alt AS "photoAlt",
        jsonb_build_object('name',author.document->'draft'->>'name','handle',author.document->>'handle','photo',author.document->>'photo') AS author,
        CASE WHEN job.id IS NOT NULL THEN jsonb_build_object(
          'id',job.id,'title',job.title,'dealership',job.dealership,'department',job.department,'location',job.location) END AS job,
        CASE WHEN original.id IS NOT NULL THEN jsonb_build_object('id',original.id,'text',original.body,
          'photo',CASE WHEN original.photo_digest IS NOT NULL THEN '/api/feed/photos/'||original.id END,
          'photoAlt',original.photo_alt,'author',
          jsonb_build_object('name',op.document->'draft'->>'name','handle',op.document->>'handle','photo',op.document->>'photo')) END AS original,
        CASE WHEN p.kind='update' THEN p.author_id<>${memberId} AND NOT EXISTS (
          SELECT 1 FROM mcp_feed_items s WHERE s.author_id=${memberId} AND s.original_id=p.id AND s.deleted_at IS NULL)
        WHEN p.job_id IS NOT NULL THEN job.owner_id<>${memberId} AND NOT EXISTS (
          SELECT 1 FROM mcp_feed_items s WHERE s.author_id=${memberId} AND s.job_id=p.job_id AND s.deleted_at IS NULL)
        ELSE false END AS "canShare"
      FROM page p JOIN mcp_records author ON author.collection='profiles' AND author.record_key=p.author_id
      LEFT JOIN mcp_feed_items media ON p.kind='update' AND media.id=p.id
      LEFT JOIN mcp_jobs job ON job.id=p.job_id
      LEFT JOIN mcp_feed_items original ON original.id=p.original_id
      LEFT JOIN mcp_records op ON op.collection='profiles' AND op.record_key=original.author_id
    )
    SELECT state.*,cards.* FROM (SELECT EXISTS (SELECT 1 FROM viewer) AS published,
      EXISTS (SELECT 1 FROM authors) AS allowed) state
    LEFT JOIN cards ON true ORDER BY cards."createdAt" DESC,cards.rank DESC,cards.id DESC`;
  if (!rows[0]?.published) return { viewer: "unpublished", items: [], nextCursor: null };
  if (!rows[0].allowed) return { viewer: "unconnected", items: [], nextCursor: null };
  const page = rows.filter(row => row.id).slice(0, feedPageSize);
  const last = page.at(-1);
  return {
    viewer: "published",
    items: page.map(({ id, kind, text, mine, author, job, original, photo, photoAlt, canShare, stamp }) => ({
      id, kind, text, mine, author, job, original, photo, photoAlt, canShare, createdAt: stamp,
    })),
    nextCursor: rows.length > feedPageSize && last ? encodeFeedCursor(last) : null,
  };
}

async function requirePublished(tx: TransactionSql, memberId: string) {
  const [member] = await tx`SELECT 1 FROM mcp_records WHERE collection='profiles' AND record_key=${memberId}`;
  if (!member) throw new FeedError("Publish your professional profile to participate in your network.");
}

type Publication = {
  kind: "update" | "shared-job" | "shared-update"; body: string; jobId: string | null; originalId: string | null;
  photo?: PreparedFeedPhoto | null; photoAlt?: string | null;
};
async function publish(memberId: string, clientId: string, publication: Publication) {
  return withWriteTransaction(async tx => {
    const { kind, body, jobId, originalId, photo, photoAlt = null } = publication;
    const digest = photo?.digest ?? null;
    await requirePublished(tx, memberId);
    if (jobId) {
      const [job] = await tx`SELECT j.owner_id FROM mcp_jobs j JOIN mcp_records p ON p.collection='profiles' AND p.record_key=j.owner_id
        WHERE j.id=${jobId} AND j.status='open'`;
      if (!job) throw new FeedError("This opening is no longer available to share.");
      if (job.owner_id === memberId) return "Your opening already appears in your connections’ feeds.";
    }
    if (originalId) {
      // Only a direct connection may share a live, original update, never another share.
      const [original] = await tx`SELECT 1 FROM mcp_feed_items f
        JOIN mcp_records p ON p.collection='profiles' AND p.record_key=f.author_id
        JOIN mcp_connections c ON c.pair_key=least(f.author_id COLLATE "C",${memberId}::text COLLATE "C")
          ||':'||greatest(f.author_id COLLATE "C",${memberId}::text COLLATE "C") AND c.status='connected'
        WHERE f.id=${originalId} AND f.kind='update' AND f.deleted_at IS NULL`;
      if (!original) throw new FeedError("This update is unavailable to share with your network.");
    }
    const [prior] = await tx`SELECT kind,body,job_id,original_id,photo_digest,photo_alt,deleted_at FROM mcp_feed_items
      WHERE author_id=${memberId} AND client_id=${clientId}`;
    if (prior) {
      if (prior.deleted_at) throw new FeedError("You already removed this post. Start a new one to post again.");
      if (prior.kind !== kind || prior.body !== body || prior.job_id !== jobId || prior.original_id !== originalId
          || prior.photo_digest !== digest || prior.photo_alt !== photoAlt) {
        throw new FeedError("This draft was already posted. Refresh the page to start a new one.");
      }
      return kind === "update" ? "Your update was posted." : "Shared with your network.";
    }
    if (jobId || originalId) {
      const [existing] = await tx`SELECT 1 FROM mcp_feed_items WHERE author_id=${memberId} AND deleted_at IS NULL
        AND (job_id=${jobId}::uuid OR original_id=${originalId}::uuid)`;
      if (existing) return "You’ve already shared this with your network.";
    }
    const [rate] = await tx`SELECT count(*)::int AS daily,
      count(*) FILTER (WHERE created_at>now()-interval '1 minute')::int AS recent
      FROM mcp_feed_items WHERE author_id=${memberId} AND created_at>now()-interval '1 day'`;
    if (rate.daily >= 30 || rate.recent >= 6) throw new FeedError("You’ve posted several times recently. Try again later.");
    const postId = randomUUID();
    await tx`INSERT INTO mcp_feed_items(id,author_id,client_id,kind,body,job_id,original_id,photo_digest,photo_alt)
      VALUES (${postId},${memberId},${clientId},${kind},${body},${jobId},${originalId},${digest},${photoAlt})`;
    if (photo) await attachFeedPhoto(tx, postId, photo);
    return kind === "update" ? "Your update was posted." : "Shared with your network.";
  });
}

export function createFeedUpdate(memberId: string, clientId: unknown, text: unknown, photo?: PreparedFeedPhoto | null, alt?: unknown) {
  return publish(memberId, feedId(clientId), {
    kind: "update", body: feedText(text, false, Boolean(photo)), photo, photoAlt: feedPhotoAlt(alt, Boolean(photo)),
    originalId: null, jobId: null,
  });
}

export function shareToFeed(memberId: string, clientId: unknown, type: unknown, targetId: unknown, text: unknown) {
  if (type !== "update" && type !== "job") throw new FeedError("Choose an opening or an original update to share.");
  const target = feedId(targetId);
  return publish(memberId, feedId(clientId), {
    kind: type === "update" ? "shared-update" : "shared-job",
    body: feedText(text, true), originalId: type === "update" ? target : null, jobId: type === "job" ? target : null,
  });
}

export async function removeFeedItem(memberId: string, itemId: unknown) {
  const id = feedId(itemId);
  return withWriteTransaction(async tx => {
    await requirePublished(tx, memberId);
    const [item] = await tx`SELECT 1 FROM mcp_feed_items WHERE id=${id} AND author_id=${memberId}`;
    if (!item) throw new FeedError("This post is unavailable.");
    // Tombstones retain the retry key and the rate-limit count while erasing private text.
    await tx`UPDATE mcp_feed_items SET body='',photo_digest=NULL,photo_alt=NULL,deleted_at=now() WHERE id=${id} AND deleted_at IS NULL`;
    await removeFeedPhoto(tx, id);
    return "Removed from the feed.";
  });
}
