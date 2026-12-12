import type { TransactionSql } from "postgres";

export async function ensureActivitySchema(tx: TransactionSql) {
  await tx`CREATE TABLE IF NOT EXISTS mcp_activity_reads (
    member_id text NOT NULL, event_key text NOT NULL, read_at timestamptz NOT NULL DEFAULT now(),
    account_collection text GENERATED ALWAYS AS ('accounts'::text) STORED,
    PRIMARY KEY(member_id,event_key),
    FOREIGN KEY(account_collection,member_id) REFERENCES mcp_records(collection,record_key) ON DELETE CASCADE
  )`;
}
