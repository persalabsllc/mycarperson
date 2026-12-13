import "server-only";
import { randomBytes, randomUUID } from "node:crypto";
import type { Sql, TransactionSql } from "postgres";
import { getCurrentAccount } from "./auth";
import { canModerate } from "./customer-reviews";
import { database } from "./database";
import {
  deskCodeHash,
  matchesDeskCode,
  privateDeskCode,
  requireDeskUuid,
} from "./desk-tent-codes";
import { withWriteTransaction } from "./store";
import {
  DeskTentError,
  deskTentCodeValid,
  normalizeDeskAddress,
  type AdminDeskTent,
  type DeskAddress,
  type DeskBatch,
  type DeskRequest,
  type DeskTent,
  type DeskTentStatus,
} from "./desk-tent-types";

type Reader = Sql | TransactionSql;
type RequestRow = Omit<DeskRequest, "createdAt" | "shippedAt"> & {
  createdAt: Date;
  shippedAt: Date | null;
};
type TentDates = { createdAt: Date; claimedAt: Date | null; expiresAt: Date };
type TentRow = Omit<AdminDeskTent, keyof TentDates | "reviewCount"> & TentDates;
type BatchRow = Omit<DeskBatch, "createdAt"> & { createdAt: Date };
const iso = (date: Date) => date.toISOString();
function requestView(r: RequestRow): DeskRequest {
  return {
    ...r,
    createdAt: iso(r.createdAt),
    shippedAt: r.shippedAt && iso(r.shippedAt),
  };
}
function tentView(r: TentRow): DeskTent {
  return {
    code: r.code,
    status: r.status,
    createdAt: iso(r.createdAt),
    claimedAt: r.claimedAt && iso(r.claimedAt),
    expiresAt: iso(r.expiresAt),
  };
}
function batchView(r: BatchRow): DeskBatch {
  return { ...r, createdAt: iso(r.createdAt) };
}
function requests(sql: Reader) {
  return sql`SELECT r.id,r.status,r.address,r.created_at AS "createdAt",r.shipped_at AS "shippedAt",
    r.tent_code AS "publicCode", a.document->>'handle' AS "memberHandle" FROM mcp_desk_requests r
    JOIN mcp_records a ON a.collection='accounts' AND a.record_key=r.member_id`;
}
function tents(sql: Reader) {
  return sql`SELECT t.public_code AS code,t.status,t.created_at AS "createdAt",t.claimed_at AS "claimedAt",
    t.expires_at AS "expiresAt",t.batch_id AS "batchId",t.position,r.id AS "requestId",a.document->>'handle' AS "ownerHandle"
    FROM mcp_desk_tents t LEFT JOIN mcp_desk_requests r ON r.tent_code=t.public_code
    LEFT JOIN mcp_records a ON a.collection='accounts' AND a.record_key=coalesce(t.owner_id,t.bound_id)`;
}
function batches(sql: Reader) {
  return sql`SELECT id,label,kit_count AS count,created_at AS "createdAt",private_reprint AS "privateReprint" FROM mcp_desk_batches`;
}

async function moderator() {
  const actor = await getCurrentAccount();
  return actor && canModerate(actor) ? actor : null;
}
async function moderate<T>(
  operation: (tx: TransactionSql, id: string) => Promise<T>,
) {
  const actor = await moderator();
  if (!actor) throw new DeskTentError("Moderator access is required.");
  return withWriteTransaction(async (tx) => {
    const [account] = await tx<
      { id: string; handle: string }[]
    >`SELECT record_key AS id,document->>'handle' AS handle FROM mcp_records
      WHERE collection='accounts' AND record_key=${actor.id}`;
    if (!account || !canModerate(account))
      throw new DeskTentError("Moderator access is required.");
    return operation(tx, actor.id);
  });
}
const invalidClaim = () =>
  new DeskTentError(
    "This desk tent could not be claimed. Check the private activation code and use the account that requested the tent.",
  );
const inventoryError = () =>
  new DeskTentError("This desk tent is unavailable for that change.");
const requestError = () =>
  new DeskTentError("This desk tent request is unavailable for that change.");

export async function getMyDeskTents(): Promise<{
  viewer: "guest" | "member";
  requests: DeskRequest[];
  tents: DeskTent[];
}> {
  const actor = await getCurrentAccount();
  if (!actor) return { viewer: "guest", requests: [], tents: [] };
  const sql = await database();
  const [rs, ts] = await Promise.all([
    sql<
      RequestRow[]
    >`${requests(sql)} WHERE r.member_id=${actor.id} ORDER BY r.created_at DESC,r.id`,
    sql<
      TentRow[]
    >`${tents(sql)} WHERE t.owner_id=${actor.id} OR t.bound_id=${actor.id} ORDER BY t.created_at DESC,t.public_code`,
  ]);
  return {
    viewer: "member",
    requests: rs.map(requestView),
    tents: ts.map(tentView),
  };
}

export async function requestDeskTent(
  actorId: string,
  clientId: string,
  address: DeskAddress,
) {
  const key = requireDeskUuid(clientId),
    cleaned = normalizeDeskAddress(address);
  return withWriteTransaction(async (tx) => {
    const [account] =
      await tx`SELECT 1 FROM mcp_records WHERE collection='accounts' AND record_key=${actorId}`;
    if (!account) throw new DeskTentError("Sign in to request a desk tent.");
    const [existing] =
      await tx`SELECT id,address=${tx.json(cleaned)}::jsonb AS matches FROM mcp_desk_requests
      WHERE member_id=${actorId} AND client_id=${key}`;
    if (existing) {
      if (existing.matches === false)
        throw new DeskTentError(
          "This mailing request was already submitted with a different address.",
        );
      return String(existing.id);
    }
    // An expired reservation must never prevent the member from requesting a replacement.
    await tx`UPDATE mcp_desk_requests r SET status='canceled',address=NULL FROM mcp_desk_tents t
      WHERE r.member_id=${actorId} AND r.status='assigned' AND t.public_code=r.tent_code AND t.status='assigned' AND t.expires_at<=now()`;
    const [pending] =
      await tx`SELECT 1 FROM mcp_desk_requests WHERE member_id=${actorId} AND status IN ('requested','assigned')
      UNION ALL SELECT 1 FROM mcp_desk_tents WHERE (bound_id=${actorId} OR owner_id=${actorId})
      AND (status='claimed' OR (status IN ('assigned','shipped') AND expires_at>now())) LIMIT 1`;
    if (pending)
      throw new DeskTentError(
        "You already have a current desk tent or mailing request.",
      );
    const id = randomUUID();
    await tx`INSERT INTO mcp_desk_requests(id,member_id,client_id,status,address)
      VALUES(${id},${actorId},${key},'requested',${tx.json(cleaned)})`;
    return id;
  });
}

async function eraseSpentKey(tx: TransactionSql, code: string) {
  await tx`DELETE FROM mcp_desk_batch_keys k USING mcp_desk_tents this
    WHERE this.public_code=${code} AND k.batch_id=this.batch_id AND NOT EXISTS
    (SELECT 1 FROM mcp_desk_tents t WHERE t.batch_id=k.batch_id AND t.claim_hash IS NOT NULL AND t.expires_at>now())`;
}

async function retire(tx: TransactionSql, code: string) {
  await tx`UPDATE mcp_desk_tents SET status='void',claim_hash=NULL,retired_at=coalesce(retired_at,now()) WHERE public_code=${code}`;
  await tx`UPDATE mcp_desk_requests SET status='canceled',address=NULL WHERE tent_code=${code} AND status IN ('requested','assigned')`;
  await eraseSpentKey(tx, code);
}

export async function cancelDeskRequest(actorId: string, requestId: string) {
  const id = requireDeskUuid(requestId);
  return withWriteTransaction(async (tx) => {
    const [r] =
      await tx`SELECT status,tent_code FROM mcp_desk_requests WHERE id=${id} AND member_id=${actorId}`;
    if (!r || r.status === "shipped") throw requestError();
    if (r.status === "canceled") return;
    if (r.tent_code) return retire(tx, r.tent_code);
    await tx`UPDATE mcp_desk_requests SET status='canceled',address=NULL WHERE id=${id}`;
  });
}

export async function deactivateDeskTent(actorId: string, code: string) {
  if (!deskTentCodeValid(code)) throw inventoryError();
  return withWriteTransaction(async (tx) => {
    const [t] =
      await tx`SELECT public_code FROM mcp_desk_tents WHERE public_code=${code} AND (bound_id=${actorId} OR owner_id=${actorId})`;
    if (!t) throw inventoryError();
    await retire(tx, code);
  });
}

export async function activeDeskTentTarget(
  tx: Reader,
  code: string,
): Promise<{ accountId: string; handle: string; name: string } | null> {
  if (!deskTentCodeValid(code)) return null;
  const [row] = await tx<
    { accountId: string; handle: string; name: string }[]
  >`SELECT a.record_key AS "accountId",
    p.document->>'handle' AS handle,coalesce(nullif(p.document->'draft'->>'name',''),p.document->>'handle') AS name
    FROM mcp_desk_tents t JOIN mcp_records a ON a.collection='accounts' AND a.record_key=t.owner_id
    JOIN mcp_records p ON p.collection='profiles' AND p.record_key=a.record_key
    WHERE t.public_code=${code} AND t.status='claimed' AND t.retired_at IS NULL`;
  return row ?? null;
}

type ScanState = {
  state: "inactive" | "unclaimed" | "unpublished" | "active";
  handle?: string;
};
export async function resolveDeskTent(code: string): Promise<ScanState> {
  if (!deskTentCodeValid(code)) return { state: "inactive" };
  const sql = await database();
  const [row] =
    await sql`SELECT t.status,t.expires_at>now() AS valid,p.document->>'handle' AS handle FROM mcp_desk_tents t
    LEFT JOIN mcp_records a ON a.collection='accounts' AND a.record_key=t.owner_id
    LEFT JOIN mcp_records p ON p.collection='profiles' AND p.record_key=a.record_key
    WHERE t.public_code=${code} AND t.retired_at IS NULL`;
  if (!row) return { state: "inactive" };
  if (row.status === "claimed")
    return row.handle
      ? { state: "active", handle: row.handle }
      : { state: "unpublished" };
  return { state: row.valid ? "unclaimed" : "inactive" };
}

export async function claimDeskTent(
  actorId: string,
  code: string,
  secret: string,
) {
  if (!deskTentCodeValid(code)) throw invalidClaim();
  return withWriteTransaction(async (tx) => {
    const [t] =
      await tx`SELECT status,owner_id,bound_id,claim_hash,expires_at>now() AS valid FROM mcp_desk_tents WHERE public_code=${code}`;
    if (t?.status === "claimed" && t.owner_id === actorId) return;
    if (
      !t ||
      !t.valid ||
      !t.claim_hash ||
      (t.bound_id && t.bound_id !== actorId) ||
      !matchesDeskCode(secret, t.claim_hash)
    )
      throw invalidClaim();
    const [member] =
      await tx`SELECT p.record_key FROM mcp_records a JOIN mcp_records p ON p.collection='profiles' AND p.record_key=a.record_key
      WHERE a.collection='accounts' AND a.record_key=${actorId}`;
    if (!member)
      throw new DeskTentError(
        "Publish your profile before activating this desk tent.",
      );
    await tx`UPDATE mcp_desk_tents SET status='claimed',owner_id=${actorId},claimed_at=now(),claim_hash=NULL WHERE public_code=${code}`;
    await eraseSpentKey(tx, code);
  });
}

function visibleDeskReviews(sql: Reader) {
  return sql`FROM mcp_desk_review_requests receipt JOIN mcp_records review ON review.collection='reviews'
    AND review.record_key=receipt.id::text WHERE receipt.confirmed_at IS NOT NULL
    AND review.document#>>'{moderation,status}' IS DISTINCT FROM 'hidden'`;
}

const pageSize = 40;
export async function getDeskAdmin(page = 1) {
  if (!(await moderator())) return null;
  const sql = await database();
  return sql.begin("isolation level repeatable read read only", async (tx) => {
    const [counts] = await tx<
      { n: number }[]
    >`SELECT greatest((SELECT count(*) FROM mcp_desk_tents),
      (SELECT count(*) FROM mcp_desk_requests),(SELECT count(*) FROM mcp_desk_batches))::integer AS n`;
    const totalPages = Math.max(1, Math.ceil(counts.n / pageSize));
    const current = Number.isSafeInteger(page)
      ? Math.max(1, Math.min(totalPages, page))
      : 1;
    const offset = (current - 1) * pageSize;
    const rs = await tx<
      RequestRow[]
    >`${requests(tx)} ORDER BY CASE r.status WHEN 'requested' THEN 0 WHEN 'assigned' THEN 1 ELSE 2 END,
      r.created_at,r.id LIMIT ${pageSize} OFFSET ${offset}`;
    const ts = await tx<
      TentRow[]
    >`${tents(tx)} ORDER BY CASE WHEN t.expires_at>now() AND t.status='stock' THEN 0
      WHEN t.expires_at>now() AND t.status='assigned' THEN 1 ELSE 2 END,t.created_at DESC,t.batch_id,t.position
      LIMIT ${pageSize} OFFSET ${offset}`;
    const bs = await tx<
      BatchRow[]
    >`${batches(tx)} ORDER BY created_at DESC,id LIMIT ${pageSize} OFFSET ${offset}`;
    const [metrics] = await tx<{ activated: number; reviewed: number }[]>`SELECT
      (SELECT count(*)::integer FROM mcp_desk_tents WHERE claimed_at IS NOT NULL) AS activated,
      (SELECT count(DISTINCT receipt.tent_code)::integer ${visibleDeskReviews(tx)}) AS reviewed`;
    const countsByTent = new Map<string, number>();
    if (ts.length) {
      const counts = await tx<
        { code: string; n: number }[]
      >`SELECT receipt.tent_code AS code,count(*)::integer AS n
        ${visibleDeskReviews(tx)} AND receipt.tent_code IN ${tx(ts.map((t) => t.code))} GROUP BY receipt.tent_code`;
      for (const entry of counts) countsByTent.set(entry.code, entry.n);
    }
    return {
      metrics,
      page: current,
      totalPages,
      hasNext: current < totalPages,
      requests: rs.map(requestView),
      batches: bs.map(batchView),
      tents: ts.map((t): AdminDeskTent => ({
        ...tentView(t),
        reviewCount: countsByTent.get(t.code) ?? 0,
        batchId: t.batchId,
        position: t.position,
        requestId: t.requestId,
        ownerHandle: t.ownerHandle,
      })),
    };
  });
}

export async function createDeskBatch(
  clientId: string,
  count: number,
  label = "",
) {
  const id = requireDeskUuid(clientId);
  if (!Number.isSafeInteger(count) || count < 1 || count > 1000)
    throw new DeskTentError("Choose between 1 and 1,000 kits.");
  if (
    typeof label !== "string" ||
    label.trim().length > 100 ||
    /[\u0000-\u001f\u007f]/.test(label)
  )
    throw new DeskTentError("Use a batch name of up to 100 characters.");
  const name = label.trim() || "Desk tent batch";
  return moderate(async (tx, adminId) => {
    const [exists] =
      await tx`SELECT created_by,kit_count,label FROM mcp_desk_batches WHERE id=${id}`;
    if (exists) {
      if (
        exists.created_by !== adminId ||
        exists.kit_count !== count ||
        exists.label !== name
      )
        throw new DeskTentError("Reload before creating another batch.");
      return id;
    }
    const printKey = randomBytes(32);
    await tx`INSERT INTO mcp_desk_batches(id,label,kit_count,created_by) VALUES(${id},${name},${count},${adminId})`;
    await tx`INSERT INTO mcp_desk_batch_keys(batch_id,print_key) VALUES(${id},${printKey})`;
    const rows = Array.from({ length: count }, (_, i) => {
      const code = randomBytes(18).toString("base64url");
      return {
        code,
        position: i + 1,
        hash: deskCodeHash(privateDeskCode(printKey, code)),
      };
    });
    await tx`INSERT INTO mcp_desk_tents(public_code,batch_id,position,status,claim_hash,expires_at)
      SELECT s.code,${id},s.position,'stock',s.hash,now()+interval '1 year'
      FROM jsonb_to_recordset(${tx.json(rows)}::jsonb) AS s(code text,position int,hash text)`;
    return id;
  });
}

export async function getPrintableDeskBatch(
  batchId: string,
  start = 1,
  count = 40,
  includeClaimCodes = false,
) {
  if (!(await moderator())) return null;
  const id = requireDeskUuid(batchId);
  if (
    !Number.isSafeInteger(start) ||
    start < 1 ||
    start > 1000 ||
    !Number.isSafeInteger(count) ||
    count < 1 ||
    count > 40
  ) {
    throw new DeskTentError(
      "Choose a range of up to 40 consecutive kits starting at position 1 or later.",
    );
  }
  const sql = await database();
  return sql.begin("isolation level repeatable read read only", async (tx) => {
    const [batch] = await tx<BatchRow[]>`${batches(tx)} WHERE id=${id}`;
    if (!batch) return null;
    const rows = await tx<
      {
        code: string;
        position: number;
        status: DeskTentStatus;
        expiresAt: Date;
        eligible: boolean;
      }[]
    >`
      SELECT public_code AS code,position,status,expires_at AS "expiresAt",(claim_hash IS NOT NULL AND expires_at>now()) AS eligible
      FROM mcp_desk_tents WHERE batch_id=${id} AND position>=${start} ORDER BY position LIMIT ${count}`;
    let key: Buffer | undefined;
    if (
      includeClaimCodes === true &&
      batch.privateReprint &&
      rows.some((t) => t.eligible)
    ) {
      const [keys] = await tx<
        { print_key: Buffer }[]
      >`SELECT print_key FROM mcp_desk_batch_keys WHERE batch_id=${id}`;
      if (!keys)
        throw new DeskTentError(
          "The private print key is missing. Retire the affected kits and create replacements.",
        );
      key = keys.print_key;
    }
    return {
      batch: batchView(batch),
      tents: rows.map((t) => ({
        code: t.code,
        position: t.position,
        status: t.status,
        expiresAt: iso(t.expiresAt),
        claimCode:
          t.eligible && key
            ? privateDeskCode(key, t.code).match(/.{4}/g)!.join("-")
            : null,
      })),
    };
  });
}

export async function assignDeskTent(requestId: string, code: string) {
  const id = requireDeskUuid(requestId);
  if (!deskTentCodeValid(code)) throw inventoryError();
  return moderate(async (tx) => {
    const [r] =
      await tx`SELECT member_id,status,tent_code FROM mcp_desk_requests WHERE id=${id}`;
    if (!r || r.status === "canceled") throw requestError();
    if (r.tent_code === code) return;
    if (r.status !== "requested") throw requestError();
    const [assigned] =
      await tx`UPDATE mcp_desk_tents SET status='assigned',bound_id=${r.member_id}
      WHERE public_code=${code} AND status='stock' AND expires_at>now() RETURNING public_code`;
    if (!assigned) throw inventoryError();
    await tx`UPDATE mcp_desk_requests SET tent_code=${code},status='assigned' WHERE id=${id}`;
  });
}

export async function shipDeskTent(code: string) {
  if (!deskTentCodeValid(code)) throw inventoryError();
  return moderate(async (tx) => {
    const [sent] =
      await tx`UPDATE mcp_desk_tents SET status=CASE WHEN status='claimed' THEN 'claimed' ELSE 'shipped' END,
      shipped_at=coalesce(shipped_at,now()) WHERE public_code=${code} AND status<>'void'
      AND (shipped_at IS NOT NULL OR status='claimed' OR expires_at>now()) RETURNING public_code`;
    if (!sent) throw inventoryError();
    await tx`UPDATE mcp_desk_requests SET status='shipped',shipped_at=now(),address=NULL
      WHERE tent_code=${code} AND status='assigned'`;
  });
}

export async function voidAdminDeskTent(code: string) {
  if (!deskTentCodeValid(code)) throw inventoryError();
  return moderate(async (tx) => {
    const [row] =
      await tx`SELECT public_code FROM mcp_desk_tents WHERE public_code=${code}`;
    if (!row) throw inventoryError();
    await retire(tx, code);
  });
}
