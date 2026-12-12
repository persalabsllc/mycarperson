import "server-only";
import type { TransactionSql, Sql } from "postgres";
import { database } from "./database";
import type { Account, Session, AuthAttempt } from "./account-types";
import type { MemberProfile } from "./member-profile-types";
import type { ReviewInvite, CustomerReview } from "./review-types";

export interface AppState {
  accounts: Account[];
  sessions: Session[];
  authAttempts: AuthAttempt[];
  profiles: MemberProfile[];
  reviewInvites: ReviewInvite[];
  reviews: CustomerReview[];
  retiredHandles: { handle: string }[];
}
type Collection = keyof AppState;
type Row = AppState[Collection][number];
const keys = {
  accounts: "id", sessions: "tokenHash", authAttempts: "key", profiles: "accountId",
  reviewInvites: "id", reviews: "id", retiredHandles: "handle",
} as const satisfies { [K in Collection]: keyof AppState[K][number] };
const all = Object.keys(keys) as Collection[];
function empty(): AppState {
  return { accounts: [], sessions: [], authAttempts: [], profiles: [], reviewInvites: [], reviews: [], retiredHandles: [] };
}

async function fetchState(sql: Sql | TransactionSql, collections: readonly Collection[]) {
  const state = empty();
  const rows = await sql<{ collection: Collection; document: Row }[]>`
    SELECT collection, document FROM mcp_records WHERE collection IN ${sql([...collections])}
    ORDER BY collection, record_key`;
  for (const { collection, document } of rows) (state[collection] as Row[]).push(document);
  return state;
}

export async function readState(collections: readonly Collection[] = all) {
  return fetchState(await database(), collections);
}

export async function readDocument<K extends Collection>(collection: K, key: string) {
  const sql = await database();
  const [row] = await sql<{document: AppState[K][number]}[]>`
    SELECT document FROM mcp_records WHERE collection=${collection} AND record_key=${key}`;
  return row?.document ?? null;
}

export async function readByField<K extends Collection>(collection: K, field: "handle" | "accountId", value: string) {
  const sql = await database();
  const rows = await sql<{document: AppState[K][number]}[]>`
    SELECT document FROM mcp_records WHERE collection=${collection} AND document->>${field}=${value}`;
  return rows.map(row => row.document);
}

function indexRows(collection: Collection, rows: Row[]) {
  return new Map(rows.map(row => {
    const id = (row as unknown as Record<string, string>)[keys[collection]];
    return [id, JSON.stringify(row)];
  }));
}

// Writers share a transaction lock so ownership, invitations and pair state stay
// consistent across functions, including when a member closes an account.
export async function withWriteTransaction<T>(change: (tx: TransactionSql) => Promise<T>): Promise<T> {
  const sql = await database();
  const result = await sql.begin(async tx => {
    await tx`SELECT pg_advisory_xact_lock(601429022)`;
    return { value: await change(tx) };
  });
  return result.value;
}

export async function mutateState<T>(change: (state: AppState, tx: TransactionSql) => T | Promise<T>, collections: readonly Collection[] = all): Promise<T> {
  return withWriteTransaction(async tx => {
    const state = await fetchState(tx, collections);
    const before = new Map(collections.map(key => [key, indexRows(key, state[key])]));
    const originalPhotos = new Set(state.profiles.map(row => row.photo).filter(Boolean));
    const value = await change(state, tx);
    for (const collection of collections) {
      const old = before.get(collection)!;
      const next = indexRows(collection, state[collection]);
      if (next.size !== state[collection].length) throw new Error("Duplicate record key.");
      for (const key of old.keys()) {
        if (!next.has(key)) await tx`DELETE FROM mcp_records WHERE collection=${collection} AND record_key=${key}`;
      }
      for (const [id, json] of next) {
        if (old.get(id) === json) continue;
        await tx`INSERT INTO mcp_records (collection, record_key, document) VALUES (${collection}, ${id}, ${json}::text::jsonb)
          ON CONFLICT (collection, record_key) DO UPDATE SET document=EXCLUDED.document`;
      }
    }
    if (collections.includes("profiles")) {
      for (const profile of state.profiles) originalPhotos.delete(profile.photo);
      for (const path of originalPhotos) {
        if (path?.startsWith("/photo/")) await tx`DELETE FROM mcp_photos WHERE digest=${path.slice(7)}`;
      }
    }
    return value;
  });
}
