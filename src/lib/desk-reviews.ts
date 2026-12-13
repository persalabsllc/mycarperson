import "server-only";
import { randomUUID } from "node:crypto";
import type { TransactionSql } from "postgres";
import { database } from "./database";
import { withWriteTransaction } from "./store";
import { activeDeskTentTarget } from "./desk-tents";
import { deskTentCodeValid } from "./desk-tent-types";
import { deskReviewEmailReady, sendDeskReviewConfirmation } from "./desk-review-email";
import { deskTentOrigin } from "./desk-tent-origin";
import { customerReviewInput, ReviewInputError, uuidPattern } from "./review-workflow";
import type { CustomerReview } from "./review-types";
import type { DeskReviewPreview } from "./desk-review-types";
import { parseDeskReview, deskReviewFingerprint, deskReviewSecretValid, deskTokenHash,
  newDeskReviewToken, newDeskReviewCode, normalizeDeskReviewCode } from "./desk-review-validation";

const closed = () => new ReviewInputError("This review link is unavailable or has expired.");
const limited = () => new ReviewInputError("Too many attempts. Please try again later.");
const deliveryError = () => new ReviewInputError("Email confirmation is unavailable. Try again or ask the professional for a one-time review code.");

async function keyForLimits(tx: TransactionSql) {
  const [salt] = await tx<{key: string}[]>`SELECT key FROM mcp_desk_review_key WHERE singleton`;
  return salt.key;
}
async function cleanup(tx: TransactionSql) {
  await tx`DELETE FROM mcp_desk_review_requests WHERE confirmed_at IS NULL AND expires_at<=now()`;
  await tx`UPDATE mcp_desk_review_requests SET retry_hash=NULL WHERE retry_hash IS NOT NULL AND confirmed_at<=now()-interval '24 hours'`;
  await tx`UPDATE mcp_desk_review_requests SET author_key=NULL WHERE author_key IS NOT NULL AND confirmed_at<=now()-interval '30 days'`;
  await tx`DELETE FROM mcp_desk_review_limits WHERE until_at<=now()`;
  await tx`DELETE FROM mcp_desk_review_codes WHERE expires_at<=now()`;
}
async function budget(tx: TransactionSql, key: string, cap: number, hours: number) {
  const [ok] = await tx`INSERT INTO mcp_desk_review_limits(key,until_at,attempts) VALUES(${key},now()+${hours}::int*interval '1 hour',1)
    ON CONFLICT(key) DO UPDATE SET attempts=mcp_desk_review_limits.attempts+1
    WHERE mcp_desk_review_limits.attempts<${cap} RETURNING key`;
  return Boolean(ok);
}
async function active(tx: TransactionSql, code: string) {
  const pro = deskTentCodeValid(code) && await activeDeskTentTarget(tx, code);
  if (!pro) throw closed();
  return pro;
}

type Draft = {name: string; rating: number; text: string};
async function publish(tx: TransactionSql, id: string, ownerId: string, method: "email"|"code", draft: Draft) {
  const record: CustomerReview = { id, accountId: ownerId, invitationId: "desk:" + id, source: "desk", deskMethod: method,
    name: draft.name, rating: draft.rating, text: draft.text, createdAt: new Date().toISOString(), reports: [], moderation: null };
  await tx`INSERT INTO mcp_records(collection,record_key,document) VALUES ('reviews',${id},${JSON.stringify(record)}::text::jsonb)`;
}

export async function requestDeskReview(code: string, nonce: string, ip: string, input: unknown) {
  if (!deskReviewEmailReady()) throw deliveryError();
  if (!uuidPattern.test(nonce)) throw closed();
  const fields = parseDeskReview(input);
  const secret = newDeskReviewToken(), hash = deskTokenHash(secret);
  const origin = deskTentOrigin();
  const id = await withWriteTransaction(async tx => {
    await cleanup(tx);
    const pro = await active(tx, code), key = await keyForLimits(tx);
    const email = fields.email.toLowerCase();
    const author = deskReviewFingerprint(key, "author/" + pro.accountId, email);
    const [prior] = await tx`SELECT id,author_key,body,name,rating,sent_at,confirmed_at,created_at>now()-interval '2 minutes' AS busy
      FROM mcp_desk_review_requests WHERE tent_code=${code} AND client_id=${nonce}`;
    if (prior) {
      if (prior.confirmed_at) return null;
      if (prior.author_key !== author || prior.name !== fields.name || prior.rating !== fields.rating || prior.body !== fields.text)
        throw new ReviewInputError("Reload the page before starting a different review.");
      if (prior.sent_at) return null;
      if (prior.busy) throw new ReviewInputError("Your confirmation request is in progress. Please wait a moment.");
    }
    if (!await budget(tx, deskReviewFingerprint(key, "delivery/source", ip), 12, 1) ||
        !await budget(tx, deskReviewFingerprint(key, "delivery/email", email), 3, 24) ||
        !await budget(tx, "delivery/owner/" + pro.accountId, 75, 24)) throw limited();
    // A stalled delivery gets a fresh provider idempotency key and secret.
    if (prior) await tx`DELETE FROM mcp_desk_review_requests WHERE id=${prior.id}`;
    const id = randomUUID();
    await tx`INSERT INTO mcp_desk_review_requests(id,client_id,tent_code,owner_id,author_key,token_hash,name,rating,body,expires_at)
      VALUES(${id},${nonce},${code},${pro.accountId},${author},${hash},${fields.name},${fields.rating},${fields.text},now()+interval '24 hours')`;
    return id;
  });
  if (!id) return;
  try { await sendDeskReviewConfirmation(fields.email, new URL("/review/desk/" + id + "#" + secret, origin).href); }
  catch {
    await withWriteTransaction(tx => tx`DELETE FROM mcp_desk_review_requests WHERE id=${id} AND token_hash=${hash} AND confirmed_at IS NULL`);
    throw deliveryError();
  }
  await withWriteTransaction(tx => tx`UPDATE mcp_desk_review_requests SET sent_at=now() WHERE id=${id} AND token_hash=${hash}`);
}

async function privateDraft(sql: Awaited<ReturnType<typeof database>>|TransactionSql, id: string, secret: string) {
  if (typeof id !== "string" || typeof secret !== "string" || !uuidPattern.test(id) || !deskReviewSecretValid(secret)) return null;
  const [draft] = await sql<{name:string;rating:number;body:string;tent_code:string;owner_id:string;author_key:string}[]>`
    SELECT name,rating,body,tent_code,owner_id,author_key FROM mcp_desk_review_requests
    WHERE id=${id} AND token_hash=${deskTokenHash(secret)} AND confirmed_at IS NULL AND expires_at>now()`;
  if (!draft) return null;
  const pro = await activeDeskTentTarget(sql,draft.tent_code);
  return pro && pro.accountId === draft.owner_id ? {draft, pro} : null;
}
export async function previewDeskReview(id: string, secret: string): Promise<DeskReviewPreview | null> {
  const result = await privateDraft(await database(), id, secret);
  return result ? {professional: result.pro.name, name: result.draft.name, rating: result.draft.rating, text: result.draft.body} : null;
}
export async function confirmDeskReview(id: string, secret: string) {
  return withWriteTransaction(async tx => {
    await cleanup(tx);
    const result = await privateDraft(tx,id,secret);
    if (!result) throw closed();
    const {draft,pro} = result;
    const [other] = await tx`SELECT 1 FROM mcp_desk_review_requests WHERE owner_id=${pro.accountId} AND author_key=${draft.author_key}
      AND confirmed_at>now()-interval '30 days'`;
    if (other) throw new ReviewInputError("A desk review from this email was already confirmed for this professional in the last 30 days.");
    await publish(tx,id,pro.accountId,"email",{name:draft.name,rating:draft.rating,text:draft.body});
    await tx`UPDATE mcp_desk_review_requests SET confirmed_at=now(),name=NULL,body=NULL,rating=NULL,token_hash=NULL WHERE id=${id}`;
    return "/" + pro.handle + "#review-" + id;
  });
}

export async function manageDeskReviewCode(accountId: string, code: string, revoke: boolean) {
  return withWriteTransaction(async tx => {
    await cleanup(tx);
    const pro = await active(tx,code);
    if (pro.accountId !== accountId) throw closed();
    if (revoke) {
      await tx`DELETE FROM mcp_desk_review_codes WHERE tent_code=${code} AND owner_id=${accountId}`;
      return null;
    }
    if (!await budget(tx, "issue/" + accountId, 40, 24)) throw limited();
    const key = await keyForLimits(tx);
    for (let attempt = 0; attempt < 3; attempt++) {
      const raw = newDeskReviewCode(), hash = deskReviewFingerprint(key, "code/" + code, raw);
      const [issued] = await tx`INSERT INTO mcp_desk_review_codes(tent_code,owner_id,code_hash,expires_at)
        VALUES (${code},${accountId},${hash},now()+interval '24 hours') ON CONFLICT DO NOTHING RETURNING tent_code`;
      if (issued) return raw.slice(0,5) + "-" + raw.slice(5);
    }
    throw new ReviewInputError("A new code could not be issued. Try again.");
  });
}

export async function useDeskReviewCode(tent: string, nonce: string, ip: string, value: unknown, input: unknown) {
  const code = normalizeDeskReviewCode(value), parsed = customerReviewInput.safeParse(input);
  if (!parsed.success) throw new ReviewInputError("Enter a display name, rating and 10–2,000 characters, and confirm permission to publish.");
  if (!code || !uuidPattern.test(nonce)) throw new ReviewInputError("Enter a valid 10-character review code.");
  const result = await withWriteTransaction(async tx => {
    await cleanup(tx);
    const pro = await active(tx,tent), key = await keyForLimits(tx);
    const {name, rating, text} = parsed.data;
    const retry = deskReviewFingerprint(key, "retry/" + tent, JSON.stringify([nonce, code, name, rating, text]));
    const [existing] = await tx`SELECT id,retry_hash FROM mcp_desk_review_requests WHERE tent_code=${tent} AND client_id=${nonce}`;
    if (existing?.retry_hash === retry) return {path:"/" + pro.handle + "#review-" + existing.id} as const;
    if (!await budget(tx, deskReviewFingerprint(key,"redeem/source",ip), 15, 1) ||
        !await budget(tx, "redeem/tent/"+tent, 60, 1)) return {error:"Too many attempts. Please try again later."} as const;
    if (existing) return {error:"Reload the page before starting a different review."} as const;
    const hash = deskReviewFingerprint(key,"code/"+tent,code);
    const [used] = await tx`DELETE FROM mcp_desk_review_codes WHERE tent_code=${tent} AND owner_id=${pro.accountId}
      AND code_hash=${hash} AND expires_at>now() RETURNING tent_code`;
    if (!used) return {error:"This one-time code is unavailable. Check the code or ask for a new one."} as const;
    const id = randomUUID();
    await tx`INSERT INTO mcp_desk_review_requests(id,client_id,tent_code,owner_id,method,expires_at,confirmed_at,retry_hash)
      VALUES (${id},${nonce},${tent},${pro.accountId},'code',now(),now(),${retry})`;
    await publish(tx,id,pro.accountId,"code",parsed.data);
    return {path:"/" + pro.handle + "#review-" + id} as const;
  });
  if (result.error) throw new ReviewInputError(result.error);
  return result.path!;
}
