import "server-only";
import { randomUUID } from "node:crypto";
import type { Sql, TransactionSql } from "postgres";
import { getCurrentAccount } from "./auth";
import { database } from "./database";
import { withWriteTransaction } from "./store";
import type { MemberProfile } from "./member-profile-types";
import type { WorkPosition } from "./work-history";
import { positionDates } from "./work-history";
import { pairKey } from "./connection-workflow";
import {
  detachedJobs, hasSecret, RecommendationError, recommendationText, requireRecommendationAction,
  secretPair, unavailable, validId,
} from "./recommendation-workflow";
import type {
  ExternalInvitation, PublicRecommendation, RecommendationAction, RecommendationDashboard, RecommendationItem,
} from "./recommendation-types";

type Row = Omit<RecommendationItem, "response"> & {
  authorName: string | null; authorRole: string | null; body: string | null;
};
type PrivateRow = Row & { ownerId: string; recipientId: string | null; inviteHash: string | null; withdrawalHash: string | null };
function detailColumns(sql: Sql | TransactionSql) {
  return sql`r.id,r.job_id AS "jobId",r.job_title AS "jobTitle",r.job_dates AS "jobDates",r.company,
    o.document->'draft'->>'name' AS "ownerName",o.document->>'handle' AS "ownerHandle",
    coalesce(p.document->'draft'->>'name',r.recipient_label) AS "recipientName",p.document->>'handle' AS "recipientHandle",
    CASE WHEN r.state='pending' AND r.created_at <= now()-interval '30 days' THEN 'expired' ELSE r.state END AS status,
    r.visible,r.decided,r.attached,r.revision,r.author_name AS "authorName",r.author_role AS "authorRole",r.body`;
}
function joins(sql: Sql | TransactionSql) {
  return sql`FROM mcp_recommendations r
    JOIN mcp_records o ON o.collection='profiles' AND o.record_key=r.owner_id
    LEFT JOIN mcp_records p ON p.collection='profiles' AND p.record_key=r.recipient_id`;
}
function item(row: Row): RecommendationItem {
  const { authorName, authorRole, body, ...rest } = row;
  return { ...rest, response: authorName && authorRole && body ? {
    id: row.id, jobId: row.jobId, name: authorName, role: authorRole, memberHandle: row.recipientHandle, text: body,
  } : null };
}

export async function getRecommendationDashboard(): Promise<RecommendationDashboard> {
  const data: RecommendationDashboard = { viewer: "guest", jobs: [], contacts: [], outgoing: [], incoming: [] };
  const account = await getCurrentAccount();
  if (!account) return data;
  const sql = await database();
  const [own] = await sql<{ document: MemberProfile }[]>`SELECT document FROM mcp_records WHERE collection='profiles' AND record_key=${account.id}`;
  if (!own) return { ...data, viewer: "unpublished" };
  const [contacts, requests] = await Promise.all([
    sql<{ handle: string; name: string }[]>`SELECT p.document->>'handle' AS handle,p.document->'draft'->>'name' AS name
      FROM mcp_connections c JOIN mcp_records p ON p.collection='profiles' AND p.record_key=
        CASE WHEN c.sender=${account.id} THEN c.recipient ELSE c.sender END
      WHERE (c.sender=${account.id} OR c.recipient=${account.id}) AND c.status='connected' ORDER BY name,handle`,
    sql<Row[]>`SELECT ${detailColumns(sql)} ${joins(sql)} WHERE r.owner_id=${account.id} OR r.recipient_id=${account.id}
      ORDER BY r.updated_at DESC,r.id`,
  ]);
  data.viewer = "published";
  data.contacts = [...contacts];
  data.jobs = (own.document.draft.workHistory ?? []).map(job => ({ id: job.id, title: job.title, company: job.company, dates: positionDates(job) }));
  for (const row of requests) (row.ownerHandle === account.handle ? data.outgoing : data.incoming).push(item(row));
  return data;
}

export async function getRecommendationRequestCount(accountId: string) {
  const sql = await database();
  const [row] = await sql<{ count: number }[]>`SELECT count(*)::int AS count FROM mcp_recommendations
    WHERE attached AND ((owner_id=${accountId} AND state='submitted' AND NOT decided)
    OR (recipient_id=${accountId} AND state='pending' AND created_at>now()-interval '30 days'))`;
  return row.count;
}

export async function publicRecommendations(accountId: string): Promise<PublicRecommendation[]> {
  const sql = await database();
  return sql<PublicRecommendation[]>`SELECT r.id,r.job_id AS "jobId",r.author_name AS name,r.author_role AS role,
    p.document->>'handle' AS "memberHandle",r.body AS text
    FROM mcp_recommendations r LEFT JOIN mcp_records p ON p.collection='profiles' AND p.record_key=r.recipient_id
    WHERE r.owner_id=${accountId} AND r.visible AND r.attached AND r.state='submitted' ORDER BY r.created_at,r.id`;
}

export async function archiveChangedJobs(tx: TransactionSql, ownerId: string, before: WorkPosition[], after: WorkPosition[]) {
  const ids = detachedJobs(before, after);
  if (ids.length) {
    await tx`UPDATE mcp_recommendations SET attached=false,visible=false,invite_hash=NULL,revision=${randomUUID()},updated_at=now()
      WHERE owner_id=${ownerId} AND attached AND job_id IN ${tx(ids)}`;
  }
}

export async function createRecommendationRequest(ownerId: string, jobId: string, handle: string, label: string) {
  if (!validId.test(jobId)) throw new RecommendationError("Choose a published position from your work history.");
  if (!handle) label = recommendationText(label, "Recipient name", 2, 80);
  else if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(handle) || handle.length>50) throw new RecommendationError("Choose a connection.");
  return withWriteTransaction(async tx => {
    const [own] = await tx<{ document: MemberProfile }[]>`SELECT document FROM mcp_records WHERE collection='profiles' AND record_key=${ownerId}`;
    const job = own?.document.draft.workHistory?.find(entry => entry.id === jobId);
    if (!job) throw new RecommendationError("Publish this position in your work history first.");
    let recipientId: string | null = null;
    if (handle) {
      const [recipient] = await tx<{ document: MemberProfile }[]>`SELECT document FROM mcp_records WHERE collection='profiles' AND document->>'handle'=${handle}`;
      if (!recipient || recipient.document.accountId === ownerId) throw new RecommendationError("Choose another member from your connections.");
      recipientId = recipient.document.accountId;
      const [edge] = await tx`SELECT 1 FROM mcp_connections WHERE pair_key=${pairKey(ownerId,recipientId)} AND status='connected'`;
      if (!edge) throw new RecommendationError("Connect with this member before sending a recommendation request.");
      label = recipient.document.draft.name;
    }
    const [budget] = await tx<{ count: number }[]>`SELECT count(*)::int AS count FROM mcp_recommendations WHERE owner_id=${ownerId} AND created_at>now()-interval '1 day'`;
    if (budget.count >= 20) throw new RecommendationError("You’ve reached today’s request limit. Try again tomorrow.");
    const [existing] = await tx`SELECT 1 FROM mcp_recommendations WHERE owner_id=${ownerId} AND job_id=${jobId}
      AND attached AND (state='submitted' OR (state IN ('pending','declined') AND created_at>now()-interval '30 days'))
      AND ((recipient_id=${recipientId}) OR (recipient_id IS NULL AND ${recipientId}::text IS NULL AND lower(recipient_label)=lower(${label})))`;
    if (existing) throw new RecommendationError("There’s already a recent request or recommendation from this person for that job.");
    const id = randomUUID();
    const grant = handle ? null : secretPair();
    await tx`INSERT INTO mcp_recommendations
      (id,owner_id,recipient_id,recipient_label,job_id,job_title,company,job_dates,invite_hash,revision)
      VALUES (${id},${ownerId},${recipientId},${label},${job.id},${job.title},${job.company},
        ${positionDates(job)},${grant?.digest ?? null},${randomUUID()})`;
    return grant ? `/account/recommendations/invite/${id}#${grant.secret}` : undefined;
  });
}

async function privateRequest(sql: Sql | TransactionSql, id: string) {
  const [row] = await sql<PrivateRow[]>`SELECT ${detailColumns(sql)},r.owner_id AS "ownerId",r.recipient_id AS "recipientId",
    r.invite_hash AS "inviteHash",r.withdrawal_hash AS "withdrawalHash" ${joins(sql)} WHERE r.id=${id}`;
  return row;
}

export async function readExternalInvitation(id: string, secret: string): Promise<ExternalInvitation | null> {
  if (!validId.test(id) || !/^[\w-]{43}$/.test(secret)) return null;
  const row = await privateRequest(await database(), id);
  if (!row || row.recipientId || !row.attached || row.status !== "pending" || !hasSecret(secret, row.inviteHash)) return null;
  return { ownerName: row.ownerName, company: row.company, jobTitle: row.jobTitle, jobDates: row.jobDates, revision: row.revision };
}

export type RecommendationInput = {
  action: RecommendationAction; revision: string; secret: string; name: string; role: string; text: string; consent: string;
};
export async function changeRecommendation(actorId: string | null, id: string, input: RecommendationInput) {
  if (!validId.test(id)) throw new RecommendationError(unavailable);
  return withWriteTransaction(async tx => {
    const row = await privateRequest(tx, id);
    if (!row) throw new RecommendationError(unavailable);
    const { action, revision, secret } = input;
    const owner = row.ownerId === actorId;
    const isWithdrawalLink = !row.recipientId && action === "withdraw" && hasSecret(secret,row.withdrawalHash);
    const author = row.recipientId ? row.recipientId === actorId :
      !owner && (isWithdrawalLink || hasSecret(secret,row.inviteHash));
    requireRecommendationAction(action, revision, {owner, author, isWithdrawalLink, attached:row.attached, state:row.status, currentRevision:row.revision});

    let path: string | undefined;
    const nextRevision = randomUUID();
    switch (action) {
      case "hide":
      case "show":
        await tx`UPDATE mcp_recommendations SET visible=${action === "show"},decided=true,revision=${nextRevision},updated_at=now() WHERE id=${id}`;
        break;
      case "decline":
      case "cancel":
      case "withdraw":
        await tx`UPDATE mcp_recommendations SET state=${action === "withdraw" ? "withdrawn" : action === "cancel" ? "cancelled" : "declined"},
          visible=false,body=NULL,author_name=NULL,author_role=NULL,invite_hash=NULL,withdrawal_hash=NULL,revision=${nextRevision},updated_at=now()
          WHERE id=${id}`;
        break;
      case "submit": {
        if (input.consent !== "yes") throw new RecommendationError("Confirm that the profile owner may display your words and attribution.");
        const name = row.recipientId ? row.recipientName : recommendationText(input.name, "Display name", 2, 80);
        const role = recommendationText(input.role, "Your role", 2, 120);
        const body = recommendationText(input.text, "Recommendation", 20, 1800);
        const withdrawal = row.recipientId ? null : secretPair();
        await tx`UPDATE mcp_recommendations SET state='submitted',body=${body},author_name=${name},author_role=${role},invite_hash=NULL,
          withdrawal_hash=${withdrawal?.digest ?? null},visible=false,decided=false,revision=${nextRevision},updated_at=now() WHERE id=${id}`;
        if (withdrawal) path = `/account/recommendations/invite/${id}#withdraw.${withdrawal.secret}`;
        break;
      }
    }
    return { handle: row.ownerHandle, path };
  });
}
