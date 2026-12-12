import "server-only";
import { canModerate } from "./customer-reviews";
import { getCurrentAccount } from "./auth";
import { database } from "./database";
import { pilotCohort, pilotSize } from "./pilot-cohort";

type Counts = {
  members: number; reviewed: number; connected: number; activated: number; mature: number; returned: number;
  customerIntros: number; handled: number; accepted: number; timedAccepted: number; hiringReplies: number;
};

export async function getPilotReadout() {
  if (!canModerate(await getCurrentAccount())) return null;
  const config = pilotCohort(process.env.MYCARPERSON_PILOT_HANDLES);
  if (config.invalid) return { error: "Check MYCARPERSON_PILOT_HANDLES. Enter up to 20 unique, comma-separated handles." } as const;
  const sql = await database();
  const selection = config.handles ? sql`AND p.document->>'handle' IN ${sql(config.handles)}` : sql``;
  const [counts] = await sql<Counts[]>`
    WITH selected AS (
      SELECT p.record_key AS id, (p.document->>'publishedAt')::timestamptz AS started
      FROM mcp_records p JOIN mcp_records a ON a.collection='accounts' AND a.record_key=p.record_key
      WHERE p.collection='profiles' AND (p.document->>'publishedAt')::timestamptz <= now() ${selection}
      ORDER BY started,p.record_key LIMIT ${pilotSize}
    ), cohort AS (
      SELECT id,started,least(now(),started+interval '720 hours') AS cutoff,
        started+interval '504 hours' AS week_start,started+interval '672 hours' AS week_end FROM selected
    ), signals AS (
      SELECT c.*,
        EXISTS (SELECT 1 FROM mcp_records r WHERE r.collection='reviews' AND r.document->>'accountId'=c.id
          AND coalesce(r.document->'moderation'->>'status','visible')='visible'
          AND (r.document->>'createdAt')::timestamptz>=c.started AND (r.document->>'createdAt')::timestamptz<c.cutoff) AS reviewed,
        EXISTS (SELECT 1 FROM mcp_connections e WHERE (e.sender=c.id OR e.recipient=c.id) AND e.status='connected'
          AND e.changed_at>=c.started AND e.changed_at<c.cutoff) AS connected,
        c.week_end<=now() AND EXISTS (
          SELECT 1 FROM (
            SELECT created_at AS at FROM mcp_jobs WHERE owner_id=c.id
            UNION ALL SELECT created_at FROM mcp_job_responses WHERE applicant_id=c.id
            UNION ALL SELECT app.hiring_updated_at FROM mcp_job_responses app JOIN mcp_jobs j ON j.id=app.job_id
              WHERE j.owner_id=c.id AND app.hiring_updated_at IS NOT NULL
            UNION ALL SELECT updated_at FROM mcp_customer_intros WHERE owner_id=c.id AND status IN ('contacted','resolved')
            UNION ALL SELECT sent_at FROM mcp_messages WHERE sender=c.id
            UNION ALL SELECT created_at FROM mcp_feed_items WHERE author_id=c.id
            UNION ALL SELECT created_at FROM mcp_feed_comments WHERE author_id=c.id
            UNION ALL SELECT created_at FROM mcp_break_room_posts WHERE author_id=c.id
            UNION ALL SELECT to_timestamp((document->>'createdAt')::double precision/1000)
              FROM mcp_records WHERE collection='reviewInvites' AND document->>'accountId'=c.id
          ) actions WHERE actions.at>=c.week_start AND actions.at<c.week_end
        ) AS returned
      FROM cohort c
    ), customer AS (
      SELECT count(*)::int AS total,count(*) FILTER (WHERE i.status IN ('contacted','resolved'))::int AS handled
      FROM cohort c JOIN mcp_customer_intros i ON i.owner_id=c.id
      WHERE i.status<>'deleted' AND i.created_at>=c.started AND i.created_at<c.cutoff
        AND i.created_at>now()-interval '90 days'
    ), career AS (
      SELECT count(*)::int AS accepted, count(r.introduced_at)::int AS timed,
        count(*) FILTER (WHERE app.id IS NOT NULL)::int AS replied
      FROM cohort c JOIN mcp_jobs j ON j.owner_id=c.id JOIN mcp_job_referrals r ON r.job_id=j.id
      LEFT JOIN mcp_job_responses app ON app.job_id=j.id AND app.applicant_id=r.candidate_id
        AND app.status<>'withdrawn' AND app.reply<>'' AND app.created_at>=r.introduced_at AND app.hiring_updated_at>=app.created_at
      WHERE r.state='introduced' AND coalesce(r.introduced_at,r.created_at)>=c.started AND coalesce(r.introduced_at,r.created_at)<c.cutoff
    )
    SELECT count(*)::int AS members, count(*) FILTER (WHERE reviewed)::int AS reviewed,
      count(*) FILTER (WHERE connected)::int AS connected, count(*) FILTER (WHERE reviewed OR connected)::int AS activated,
      count(*) FILTER (WHERE week_end<=now())::int AS mature, count(*) FILTER (WHERE returned)::int AS returned,
      (SELECT total FROM customer) AS "customerIntros",(SELECT handled FROM customer) AS handled,
      (SELECT accepted FROM career) AS accepted,(SELECT timed FROM career) AS "timedAccepted",(SELECT replied FROM career) AS "hiringReplies" FROM signals`;
  return { counts, configured: config.handles?.length ?? null } as const;
}
