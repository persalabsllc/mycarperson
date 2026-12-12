import "server-only";
import { randomUUID } from "node:crypto";
import { getCurrentAccount } from "./auth";
import { pairKey } from "./connection-workflow";
import { database } from "./database";
import { withWriteTransaction } from "./store";
import { nextReferralState, ReferralError, type ReferralDecision, type ReferralSnapshot, type ReferralState } from "./referral-workflow";

export { ReferralError, type ReferralDecision } from "./referral-workflow";

export async function suggestColleague(actor: string, jobId: string, candidate: string, note: string) {
  if (actor === candidate || !candidate || note.length > 800) throw new ReferralError("Choose a colleague and keep your note to 800 characters.");
  await withWriteTransaction(async tx => {
    const [eligible] = await tx`SELECT c.revision FROM mcp_jobs j
      JOIN mcp_connections c ON c.pair_key=${pairKey(actor,candidate)} AND c.status='connected'
      JOIN mcp_records a ON a.collection='profiles' AND a.record_key=${actor}
      JOIN mcp_records p ON p.collection='profiles' AND p.record_key=${candidate}
      WHERE j.id=${jobId} AND j.status='open' AND j.owner_id<>${candidate}`;
    if (!eligible) throw new ReferralError("Choose a current connection for an open job.");
    const [existing] = await tx`SELECT id FROM mcp_job_referrals WHERE job_id=${jobId} AND referrer_id=${actor} AND candidate_id=${candidate}`;
    if (existing) return;
    const [budget] = await tx`SELECT count(*)::int AS used FROM mcp_job_referrals WHERE referrer_id=${actor} AND created_at>now()-interval '1 day'`;
    if (budget.used >= 20) throw new ReferralError("You’ve reached today’s limit of 20 suggestions.");
    await tx`INSERT INTO mcp_job_referrals (id,job_id,referrer_id,candidate_id,connection_revision,state,note,revision)
      VALUES (${randomUUID()},${jobId},${actor},${candidate},${eligible.revision},'pending',${note},${randomUUID()})`;
  });
}

export async function decideReferral(actor: string, id: string, revision: string, decision: ReferralDecision, note: string) {
  return withWriteTransaction(async tx => {
    const [row] = await tx<(ReferralSnapshot & { job_id: string })[]>`
      SELECT r.job_id,r.referrer_id,r.candidate_id,r.revision,r.state,
        (j.status='open' AND EXISTS (
          SELECT 1 FROM mcp_connections c JOIN mcp_records p ON p.collection='profiles' AND p.record_key=r.candidate_id
          WHERE c.pair_key=least(r.referrer_id COLLATE "C",r.candidate_id COLLATE "C") || ':' ||
                greatest(r.referrer_id COLLATE "C",r.candidate_id COLLATE "C")
            AND c.revision=r.connection_revision AND c.status='connected')) AS available
      FROM mcp_job_referrals r JOIN mcp_jobs j ON j.id=r.job_id
      WHERE r.id=${id} AND (r.candidate_id=${actor} OR r.referrer_id=${actor})`;
    if (!row) throw new ReferralError("This suggestion has changed. Refresh to see its status.");
    const next = nextReferralState(row, actor, revision, decision);
    if (next === "introduced") {
      const [prior] = await tx`SELECT 1 FROM mcp_job_referrals WHERE job_id=${row.job_id} AND candidate_id=${actor} AND state='introduced'`;
      if (prior) throw new ReferralError("You already have an introduction for this job.");
      if (note.length > 800) throw new ReferralError("Keep your note to 800 characters.");
    }
    await tx`UPDATE mcp_job_referrals SET state=${next}, introduced_at=CASE WHEN ${next}::text='introduced' THEN now() ELSE introduced_at END,
      revision=${randomUUID()}, candidate_note=${decision === "accept" ? note : ""} WHERE id=${id}`;
    return String(row.job_id);
  });
}

type PersonOption = { id: string; name: string; workplace: string };
type Intro = { id: string; name: string; handle: string; referrer: string; note: string; candidate_note: string };

export async function getJobReferrals(jobId: string) {
  const account = await getCurrentAccount();
  if (!account) return null;
  const sql = await database();
  const [job] = await sql`SELECT owner_id,status FROM mcp_jobs WHERE id=${jobId}`;
  if (!job) return null;
  const options = job.status === "open" ? await sql<PersonOption[]>`
    SELECT p.record_key AS id,p.document->'draft'->>'name' AS name,
      p.document->'draft'->>'dealership' AS workplace FROM mcp_connections c
    JOIN mcp_records p ON p.collection='profiles' AND p.record_key=CASE WHEN c.sender=${account.id} THEN c.recipient ELSE c.sender END
    JOIN mcp_records me ON me.collection='profiles' AND me.record_key=${account.id}
    WHERE (c.sender=${account.id} OR c.recipient=${account.id}) AND c.status='connected' AND p.record_key<>${job.owner_id}
    AND NOT EXISTS (SELECT 1 FROM mcp_job_referrals r WHERE r.job_id=${jobId} AND r.referrer_id=${account.id} AND r.candidate_id=p.record_key)
    ORDER BY name,p.record_key` : [];
  const owner = job.owner_id === account.id;
  const introductions = owner ? await sql<Intro[]>`
    SELECT r.id,p.document->'draft'->>'name' AS name,p.document->>'handle' AS handle,
      a.document->'draft'->>'name' AS referrer,r.note,r.candidate_note FROM mcp_job_referrals r
    JOIN mcp_records p ON p.collection='profiles' AND p.record_key=r.candidate_id
    JOIN mcp_records a ON a.collection='profiles' AND a.record_key=r.referrer_id
    JOIN mcp_jobs j ON j.id=r.job_id AND j.owner_id=${account.id}
    WHERE r.job_id=${jobId} AND r.state='introduced' ORDER BY r.created_at DESC,r.id` : [];
  return { options, introductions, owner, open: job.status === "open" };
}

export type ReferralSummary = {
  id: string; revision: string; job_id: string; title: string; dealership: string; state: ReferralState;
  name: string; note: string; available: boolean; incoming: boolean;
};

export async function referralInbox() {
  const account = await getCurrentAccount();
  if (!account) return null;
  const sql = await database();
  return sql<ReferralSummary[]>`SELECT r.id,r.revision,r.job_id,j.title,j.dealership,r.state,r.note,
    (r.candidate_id=${account.id}) AS incoming,p.document->'draft'->>'name' AS name,
    (j.status='open' AND (r.candidate_id<>${account.id} OR NOT EXISTS (SELECT 1 FROM mcp_job_referrals i
      WHERE i.job_id=r.job_id AND i.candidate_id=r.candidate_id AND i.id<>r.id AND i.state='introduced'))
      AND EXISTS (SELECT 1 FROM mcp_connections c WHERE c.revision=r.connection_revision AND c.status='connected'
      AND c.pair_key=least(r.referrer_id COLLATE "C",r.candidate_id COLLATE "C") || ':' || greatest(r.referrer_id COLLATE "C",r.candidate_id COLLATE "C"))) AS available
    FROM mcp_job_referrals r JOIN mcp_jobs j ON j.id=r.job_id
    JOIN mcp_records p ON p.collection='profiles' AND p.record_key=CASE WHEN r.candidate_id=${account.id} THEN r.referrer_id ELSE r.candidate_id END
    WHERE (r.candidate_id=${account.id} OR r.referrer_id=${account.id})
    ORDER BY (r.state='pending') DESC,r.created_at DESC,r.id`;
}

export async function pendingIntroCount() {
  const account = await getCurrentAccount();
  if (!account) return 0;
  const sql = await database();
  const [row] = await sql<{ count: number }[]>`
    SELECT count(*)::int AS count FROM mcp_job_referrals r
    JOIN mcp_jobs j ON j.id=r.job_id AND j.status='open'
    JOIN mcp_connections c ON c.pair_key=least(r.referrer_id COLLATE "C",r.candidate_id COLLATE "C") || ':' || greatest(r.referrer_id COLLATE "C",r.candidate_id COLLATE "C")
      AND c.revision=r.connection_revision AND c.status='connected'
    WHERE r.candidate_id=${account.id} AND r.state='pending'
      AND NOT EXISTS (SELECT 1 FROM mcp_job_referrals i WHERE i.candidate_id=r.candidate_id AND i.job_id=r.job_id AND i.state='introduced')`;
  return row.count;
}
