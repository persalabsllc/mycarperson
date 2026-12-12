import "server-only";
import type { Sql, TransactionSql } from "postgres";
import { database } from "./database";
import { feedAudience } from "./feed-audience";
import { withWriteTransaction } from "./store";

type Client = Sql | TransactionSql;
type Activity = { key: string; happened: Date; cursor_date: string; title: string; detail: string; href: string; unread: boolean };

function commentScope(sql: Client, me: string) {
  // Start from the member's own threads and comments so loading a quiet inbox
  // doesn't scan every conversation among their connections.
  return sql`FROM (
    SELECT response.id FROM mcp_feed_items own
      JOIN mcp_feed_comments response ON response.post_id=own.id WHERE own.author_id=${me} AND own.deleted_at IS NULL
    UNION SELECT response.id FROM mcp_jobs own
      JOIN mcp_feed_comments response ON response.job_id=own.id WHERE own.owner_id=${me} AND own.status='open'
    UNION SELECT response.id FROM mcp_feed_comments own
      JOIN mcp_feed_comments response ON response.parent_id=own.id WHERE own.author_id=${me} AND own.deleted_at IS NULL
    ) candidate
    JOIN mcp_feed_comments c ON c.id=candidate.id
    JOIN mcp_feed_activities a ON a.id=coalesce(c.post_id,c.job_id) AND a.rank=CASE WHEN c.job_id IS NULL THEN 0 ELSE 1 END
    JOIN mcp_records writer ON writer.collection='profiles' AND writer.record_key=c.author_id
    LEFT JOIN mcp_feed_comments parent ON parent.id=c.parent_id
    WHERE c.deleted_at IS NULL AND c.author_id<>${me}
    AND ${feedAudience(sql,sql`${me}::text`)} AND ${feedAudience(sql,sql`c.author_id`)}`;
}

// Derive each entry from its current audience and source status. Inbox receipts
// store only opaque keys, so withdrawn items and lost access disappear immediately.
function events(sql: Client, me: string) {
  return sql`WITH profiles AS NOT MATERIALIZED (
      SELECT record_key id, document->'draft'->>'name' name, document->>'handle' handle
      FROM mcp_records WHERE collection='profiles'
    ), peers AS (
      SELECT e.pair_key,e.revision,p.* FROM mcp_connections e JOIN profiles p ON p.id=
        CASE WHEN e.sender=${me} THEN e.recipient ELSE e.sender END
      WHERE e.status='connected' AND (e.sender=${me} OR e.recipient=${me})
    ), events(key,happened,title,detail,href) AS (
      SELECT 'comment-'||c.id,c.created_at,CASE WHEN parent.author_id=${me} THEN 'Reply to your comment'
        ELSE 'Comment on your post' END, writer.document->'draft'->>'name','/account/activity/comments/'||c.id
      ${commentScope(sql,me)}
      UNION ALL
      SELECT 'message-'||m.id,m.sent_at,'Private message',p.name,'/account/messages/'||p.handle
      FROM peers p JOIN LATERAL (SELECT id,sent_at FROM mcp_messages WHERE pair_key=p.pair_key
        AND recipient=${me} AND read_at IS NULL ORDER BY id DESC LIMIT 1) m ON true
      UNION ALL
      SELECT 'connection-'||e.revision,e.changed_at,'Connection request',p.name,'/account/network#member-'||p.handle
      FROM mcp_connections e JOIN profiles p ON p.id=e.sender WHERE e.recipient=${me} AND e.status='pending'
      UNION ALL
      SELECT 'connected-'||p.revision,e.changed_at,'Connection accepted',p.name,'/account/network#member-'||p.handle
      FROM peers p JOIN mcp_connections e ON e.pair_key=p.pair_key WHERE e.sender=${me}
      UNION ALL
      SELECT 'review-'||r.record_key,(r.document->>'createdAt')::timestamptz,'New customer review',
        r.document->>'name','/'||p.handle||'?tab=reviews#review-'||r.record_key
      FROM mcp_records r JOIN profiles p ON p.id=${me} WHERE r.collection='reviews'
        AND r.document->>'accountId'=${me} AND r.document->'moderation'->>'status' IS DISTINCT FROM 'hidden'
      UNION ALL
      SELECT 'recommendation-request-'||r.id,r.created_at,'Coworker recommendation requested',
        p.name||' · '||r.company,'/account/recommendations#recommendation-'||r.id
      FROM mcp_recommendations r JOIN profiles p ON p.id=r.owner_id WHERE r.recipient_id=${me}
        AND r.attached AND r.state='pending' AND r.created_at>now()-interval '30 days'
      UNION ALL
      SELECT 'recommendation-response-'||r.revision,r.updated_at,'Coworker recommendation received',
        coalesce(r.author_name,r.recipient_label)||' · '||r.company,'/account/recommendations#recommendation-'||r.id
      FROM mcp_recommendations r WHERE r.owner_id=${me} AND r.state='submitted' AND r.attached AND NOT r.decided
      UNION ALL
      SELECT 'applicant-'||r.id||'-'||(extract(epoch FROM r.created_at)*1000000)::bigint,r.created_at,'New job applicant',p.name||' · '||j.title,
        '/account/careers/'||j.id||'#response-'||r.id FROM mcp_jobs j JOIN mcp_job_responses r ON r.job_id=j.id
        JOIN profiles p ON p.id=r.applicant_id WHERE j.owner_id=${me} AND r.status<>'withdrawn'
      UNION ALL
      SELECT 'hiring-'||r.id||'-'||(extract(epoch FROM r.hiring_updated_at)*1000000)::bigint,r.hiring_updated_at,'Hiring update',j.title||' · '||j.dealership,
        '/account/careers/'||j.id||'#my-response' FROM mcp_job_responses r JOIN mcp_jobs j ON r.job_id=j.id
        JOIN profiles p ON p.id=j.owner_id WHERE r.applicant_id=${me} AND r.status<>'withdrawn' AND r.hiring_updated_at IS NOT NULL
      UNION ALL
      SELECT 'suggestion-'||r.id,r.created_at,'Job suggested for you',p.name||' · '||j.title,
        '/account/careers/referrals#referral-'||r.id FROM mcp_job_referrals r JOIN mcp_jobs j ON j.id=r.job_id
        JOIN peers p ON p.id=r.referrer_id AND p.revision=r.connection_revision WHERE r.state='pending'
        AND r.candidate_id=${me} AND j.status='open' AND NOT EXISTS (SELECT 1 FROM mcp_job_referrals other
          WHERE other.candidate_id=r.candidate_id AND other.job_id=r.job_id AND other.state='introduced')
      UNION ALL
      SELECT 'job-intro-'||r.revision,coalesce(r.introduced_at,r.created_at),'Candidate introduction',p.name||' · '||j.title,
        '/account/careers/'||j.id||'#referral-'||r.id FROM mcp_job_referrals r JOIN mcp_jobs j ON j.id=r.job_id
        JOIN profiles p ON p.id=r.candidate_id JOIN profiles referrer ON referrer.id=r.referrer_id
        WHERE r.state='introduced' AND j.owner_id=${me}
      UNION ALL
      SELECT 'intro-'||i.id,i.created_at,'Customer introduction','A customer asked you to get in touch.',
        '/account/customer-intros?intro='||i.id||'#intro-'||i.id FROM mcp_customer_intros i
        WHERE i.owner_id=${me} AND i.status='new' AND i.created_at>now()-interval '90 days'
      UNION ALL
      SELECT 'room-'||i.id,i.created_at,'Break Room invitation',p.name||' · '||r.name,
        '/account/break-rooms#invite-'||i.id FROM mcp_break_room_invites i JOIN mcp_break_rooms r ON r.id=i.room_id
        JOIN peers p ON p.id=i.inviter_id AND p.revision=i.edge_revision WHERE i.invited_id=${me}
    )
    SELECT e.*,receipt.event_key IS NULL AS unread FROM events e
    LEFT JOIN mcp_activity_reads receipt ON receipt.member_id=${me} AND receipt.event_key=e.key
    WHERE EXISTS (SELECT 1 FROM profiles WHERE id=${me})`;
}

export async function activityCount(me: string) {
  const sql=await database();
  const [result]=await sql<{count:number}[]>`SELECT count(*)::int AS count FROM (${events(sql,me)}) visible WHERE unread`;
  return result.count;
}

export async function listActivity(me: string, onlyUnread: boolean, before: { date: string; key: string } | null) {
  const sql=await database();
  return sql<Activity[]>`SELECT *,to_char(happened AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS cursor_date FROM (${events(sql,me)}) visible
    WHERE ${onlyUnread ? sql`unread` : sql`true`}
      ${before ? sql`AND (happened,key)<(${before.date}::timestamptz,${before.key})` : sql``}
    ORDER BY happened DESC,key DESC LIMIT 31`;
}

export async function readActivity(me: string, key: string | null) {
  return withWriteTransaction(async tx => {
    const rows=await tx<{href:string}[]>`WITH available AS MATERIALIZED (
        SELECT key,href,unread FROM (${events(tx,me)}) e ${key ? tx`WHERE key=${key}` : tx`WHERE unread`}
      ), receipts AS (
        INSERT INTO mcp_activity_reads(member_id,event_key) SELECT ${me},key FROM available WHERE unread
        ON CONFLICT DO NOTHING
      ) SELECT href FROM available LIMIT 1`;
    return rows[0]?.href;
  });
}

export async function activityComment(me: string, id: string) {
  if (!/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id)) return null;
  const sql=await database();
  const [item]=await sql<{id:string; source:"post"|"job"; item_id:string; parent_id:string|null; parent_body:string|null;
    text:string; author:string; handle:string; subject:string; post:string}[]>`
    SELECT c.id,CASE WHEN c.job_id IS NULL THEN 'post' ELSE 'job' END AS source,
      a.id AS item_id,c.parent_id,c.body AS text,writer.document->'draft'->>'name' AS author,
      writer.document->>'handle' AS handle, a.body AS post,
      CASE WHEN a.job_id IS NOT NULL THEN (SELECT title FROM mcp_jobs WHERE id=a.job_id)
        WHEN a.kind='shared-update' THEN 'Shared update' ELSE 'Across the Lot update' END AS subject,
      CASE WHEN parent.deleted_at IS NULL AND ${feedAudience(sql,sql`parent.author_id`)} THEN parent.body END AS parent_body
    ${commentScope(sql,me)} AND c.id=${id}`;
  return item??null;
}
