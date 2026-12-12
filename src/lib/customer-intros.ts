import "server-only";
import { createHash, randomUUID } from "node:crypto";
import type { TransactionSql } from "postgres";
import { database } from "./database";
import { withWriteTransaction } from "./store";
import type { CustomerIntro, IntroFields } from "./customer-intro-types";
import { CustomerIntroError, parseCustomerIntro, parseIntroStatus, validIntroId } from "./customer-intro-validation";

export async function introRecipient(handle: string) {
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(handle) || handle.length > 50) return null;
  const sql = await database();
  const [row] = await sql<{ name: string; dealership: string; role: string }[]>`
    SELECT document->'draft'->>'name' AS name,document->'draft'->>'dealership' AS dealership,
      document->'draft'->>'role' AS role FROM mcp_records WHERE collection='profiles' AND document->>'handle'=${handle}`;
  return row ?? null;
}

async function removeExpired(tx: TransactionSql) {
  await tx`DELETE FROM mcp_customer_intros WHERE created_at <= now()-interval '90 days'`;
  await tx`DELETE FROM mcp_customer_intro_limits WHERE since <= now()-interval '1 hour'`;
}

export async function submitCustomerIntro(handle: string, clientId: string, source: string,
  input: Record<keyof IntroFields | "consent", unknown>) {
  if (!validIntroId(clientId) || !handle || handle.length > 50) throw new CustomerIntroError("Reload the introduction form and try again.");
  const fields = parseCustomerIntro(input);
  const sourceKey = createHash("sha256").update("customer-intro/hour/" + source).digest("hex");
  await withWriteTransaction(async tx => {
    await removeExpired(tx);
    const [pro] = await tx<{ id: string }[]>`SELECT profile.record_key AS id FROM mcp_records profile
      JOIN mcp_records account ON account.collection='accounts' AND account.record_key=profile.record_key
      WHERE profile.collection='profiles' AND profile.document->>'handle'=${handle}`;
    if (!pro) throw new CustomerIntroError("This professional’s introduction page is unavailable.");
    const [prior] = await tx<(IntroFields & { status: string })[]>`SELECT name,method,contact,need,status FROM mcp_customer_intros
      WHERE owner_id=${pro.id} AND client_id=${clientId}`;
    if (prior) {
      if (prior.status === "deleted" || prior.name !== fields.name || prior.method !== fields.method ||
          prior.contact !== fields.contact || prior.need !== fields.need) {
        throw new CustomerIntroError("Open a fresh form to send another introduction.");
      }
      return;
    }
    const [volume] = await tx`SELECT count(*)::int AS count FROM mcp_customer_intros WHERE owner_id=${pro.id} AND created_at>now()-interval '1 day'`;
    if (volume.count >= 75) throw new CustomerIntroError("This introduction inbox is busy. Please try again tomorrow.");
    const [budget] = await tx`INSERT INTO mcp_customer_intro_limits(key,submissions) VALUES (${sourceKey},1)
      ON CONFLICT (key) DO UPDATE SET submissions=mcp_customer_intro_limits.submissions+1
      WHERE mcp_customer_intro_limits.submissions<5 RETURNING submissions`;
    if (!budget) throw new CustomerIntroError("You’ve sent several introductions recently. Try again in an hour.");
    await tx`INSERT INTO mcp_customer_intros(id,owner_id,client_id,name,method,contact,need,revision)
      VALUES (${randomUUID()},${pro.id},${clientId},${fields.name},${fields.method},${fields.contact},${fields.need},${randomUUID()})`;
  });
}

export async function countNewCustomerIntros(accountId: string) {
  const sql = await database();
  const [row] = await sql`SELECT count(*)::int AS count FROM mcp_customer_intros WHERE owner_id=${accountId}
    AND status='new' AND created_at>now()-interval '90 days'`;
  return Number(row.count);
}

export async function listCustomerIntros(accountId: string, rawPage = 1, focused?: string) {
  const page = Math.max(1, Math.min(10000, Math.trunc(rawPage) || 1));
  if (focused !== undefined && !validIntroId(focused)) return { page: 1, hasMore: false, items: [] as CustomerIntro[] };
  const rows = await withWriteTransaction(async tx => {
    await removeExpired(tx);
    const focus = focused ? tx`AND id=${focused}` : tx``;
    return tx<(Omit<CustomerIntro, "createdAt"> & {created_at: Date})[]>`SELECT id,name,method,contact,need,status,revision,created_at
      FROM mcp_customer_intros WHERE owner_id=${accountId} AND status<>'deleted' AND created_at>now()-interval '90 days'
      ${focus} ORDER BY created_at DESC,id LIMIT 21 OFFSET ${(page - 1) * 20}`;
  });
  return { page, hasMore: rows.length > 20,
    items: rows.slice(0, 20).map(({created_at, ...row}) => ({...row, createdAt: created_at.toISOString()})) };
}

export async function manageCustomerIntro(accountId: string, id: string, revision: string, value: unknown) {
  if (!validIntroId(id) || !validIntroId(revision)) throw new CustomerIntroError("This introduction is unavailable.");
  const status = parseIntroStatus(value);
  await withWriteTransaction(async tx => {
    await removeExpired(tx);
    const [current] = await tx<{status: string; revision: string}[]>`SELECT status,revision FROM mcp_customer_intros WHERE id=${id} AND owner_id=${accountId}`;
    if (!current) throw new CustomerIntroError("This introduction is unavailable.");
    if (current.status === status) return;
    if (current.status === "deleted" || current.revision !== revision) throw new CustomerIntroError("This introduction changed. Refresh the inbox and try again.");
    if (status === "deleted") {
      await tx`UPDATE mcp_customer_intros SET name='',method='',contact='',need='',status='deleted',
        revision=${randomUUID()},updated_at=now() WHERE id=${id} AND owner_id=${accountId}`;
    } else {
      await tx`UPDATE mcp_customer_intros SET status=${status},revision=${randomUUID()},updated_at=now() WHERE id=${id} AND owner_id=${accountId}`;
    }
  });
}
