import "server-only";
import { randomUUID } from "node:crypto";
import type { Sql, TransactionSql } from "postgres";
import { commentPageSize, type CommentPage, type CommentSource, type FeedComment } from "./comment-types";
import { commentCursor, commentSource, commentText, CommentUnavailable } from "./comment-validation";
import { database } from "./database";
import { feedAudience } from "./feed-audience";
import { FeedError, feedId } from "./feed-validation";
import { withWriteTransaction } from "./store";

type Query = Sql | TransactionSql;
type CommentRow = FeedComment & { allowed: boolean; seq: string };

function visibleActivity(sql: Query, actor: string, source: CommentSource, id: string) {
  return sql`SELECT a.author_id,a.original_author_id FROM mcp_feed_activities a
    WHERE a.id=${id} AND a.rank=${source === "job" ? 1 : 0} AND ${feedAudience(sql, sql`${actor}::text`)}`;
}

// A discussion belongs to a displayed share or opening, independently of other
// activities with the same subject. Select the indexed column for that source.
function belongsToActivity(sql: Query, source: CommentSource, id: string) {
  return source === "job" ? sql`c.job_id=${id}` : sql`c.post_id=${id}`;
}

export async function readThread(actor: string, sourceInput: CommentSource, itemId: string, parentId?: string | null, before?: string): Promise<CommentPage | null> {
  const source = commentSource(sourceInput);
  const id = feedId(itemId);
  const parent = parentId == null ? null : feedId(parentId);
  const cursor = commentCursor(before);
  const sql = await database();
  const active = sql`(c.deleted_at IS NULL AND ${feedAudience(sql, sql`c.author_id`)})`;
  const replies = sql`FROM mcp_feed_comments child WHERE child.parent_id=c.id AND child.deleted_at IS NULL
    AND ${feedAudience(sql, sql`child.author_id`)}`;
  const rootVisible = sql`(${active} OR EXISTS (SELECT 1 ${replies}))`;
  const target = belongsToActivity(sql, source, id);
  const parentScope = parent ? sql`WHERE EXISTS (SELECT 1 FROM mcp_feed_comments c
    WHERE ${target} AND c.id=${parent} AND c.parent_id IS NULL AND ${rootVisible})` : sql``;
  const level = parent ? sql`c.parent_id=${parent} AND ${active}` : sql`c.parent_id IS NULL AND ${rootVisible}`;
  const boundary = cursor ? sql`AND c.seq<${cursor}::bigint` : sql``;
  const rows = await sql<CommentRow[]>`
    WITH activity AS (${visibleActivity(sql, actor, source, id)}),
    scope AS (SELECT a.* FROM activity a ${parentScope}),
    page AS (
      SELECT c.id,c.seq,c.parent_id,c.author_id,c.body,c.created_at,${active} AS live
      FROM scope a JOIN mcp_feed_comments c ON ${target}
      WHERE ${level} ${boundary}
      ORDER BY c.seq DESC LIMIT ${commentPageSize + 1}
    ), cards AS (
      SELECT c.id,c.seq,c.parent_id AS "parentId",c.created_at AS "createdAt",NOT c.live AS deleted,
        (c.live AND c.author_id=${actor}) AS mine,
        CASE WHEN c.live THEN c.body ELSE '' END AS text,
        CASE WHEN c.live THEN jsonb_build_object('name',p.document->'draft'->>'name',
          'handle',p.document->>'handle','photo',p.document->>'photo') END AS author,
        CASE WHEN c.parent_id IS NULL THEN (SELECT count(*)::int ${replies}) ELSE 0 END AS "replyCount"
      FROM page c CROSS JOIN scope a LEFT JOIN mcp_records p ON p.collection='profiles' AND p.record_key=c.author_id
    )
    SELECT guard.allowed,cards.* FROM (SELECT EXISTS (SELECT 1 FROM scope) AS allowed) guard
    LEFT JOIN cards ON true ORDER BY cards.seq DESC`;
  if (!rows[0]?.allowed) return null;
  const page = rows.filter(row => row.id).slice(0, commentPageSize);
  return {
    items: page.map(row => ({
      id: row.id, parentId: row.parentId, createdAt: new Date(row.createdAt).toISOString(), deleted: row.deleted,
      mine: row.mine, text: row.text, author: row.author, replyCount: row.replyCount,
    })),
    nextCursor: rows.length > commentPageSize ? String(page[page.length - 1].seq) : null,
  };
}

async function requireActivity(tx: TransactionSql, actor: string, source: CommentSource, id: string) {
  const [activity] = await visibleActivity(tx, actor, source, id);
  if (!activity) throw new CommentUnavailable();
}

export async function addFeedComment(actor: string, sourceInput: CommentSource, itemId: string, parentId: string | null, body: unknown, clientId: string) {
  const source = commentSource(sourceInput);
  const id = feedId(itemId), key = feedId(clientId);
  const parent = parentId == null ? null : feedId(parentId);
  const text = commentText(body);
  await withWriteTransaction(async tx => {
    await requireActivity(tx, actor, source, id);
    if (parent) {
      const [root] = await tx`SELECT 1 FROM (${visibleActivity(tx, actor, source, id)}) a
        JOIN mcp_feed_comments c ON ${belongsToActivity(tx, source, id)}
        WHERE c.id=${parent} AND c.parent_id IS NULL AND c.deleted_at IS NULL
        AND ${feedAudience(tx, tx`c.author_id`)}`;
      if (!root) throw new CommentUnavailable();
    }
    const postId = source === "post" ? id : null;
    const jobId = source === "job" ? id : null;
    const [prior] = await tx`SELECT parent_id,post_id,job_id,body,deleted_at FROM mcp_feed_comments
      WHERE author_id=${actor} AND client_id=${key}`;
    if (prior) {
      if (prior.deleted_at || prior.body !== text || prior.parent_id !== parent || prior.post_id !== postId || prior.job_id !== jobId) {
        throw new FeedError("This draft was already submitted. Refresh the discussion before posting again.");
      }
      return;
    }
    const [rate] = await tx`SELECT count(*)::int AS daily,
      count(*) FILTER (WHERE created_at>now()-interval '1 minute')::int AS recent
      FROM mcp_feed_comments WHERE author_id=${actor} AND created_at>now()-interval '1 day'`;
    if (rate.recent >= 10 || rate.daily >= 80) throw new FeedError("You’ve posted several comments recently. Try again later.");
    await tx`INSERT INTO mcp_feed_comments(id,post_id,job_id,parent_id,author_id,client_id,body)
      VALUES (${randomUUID()},${postId},${jobId},${parent},${actor},${key},${text})`;
  });
}

export async function removeFeedComment(actor: string, sourceInput: CommentSource, itemId: string, commentId: string) {
  const source = commentSource(sourceInput);
  const id = feedId(itemId), comment = feedId(commentId);
  await withWriteTransaction(async tx => {
    await requireActivity(tx, actor, source, id);
    const [own] = await tx`UPDATE mcp_feed_comments c SET deleted_at=coalesce(deleted_at,now()),body=''
      WHERE c.id=${comment} AND c.author_id=${actor} AND ${belongsToActivity(tx, source, id)}
      RETURNING c.id`;
    if (!own) throw new CommentUnavailable();
  });
}
