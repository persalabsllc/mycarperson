import type { TransactionSql } from "postgres";

export async function ensureRecommendationSchema(tx: TransactionSql) {
  await tx`CREATE TABLE IF NOT EXISTS mcp_recommendations (
    id uuid PRIMARY KEY, owner_id text NOT NULL, recipient_id text,
    account_collection text GENERATED ALWAYS AS ('accounts'::text) STORED,
    FOREIGN KEY (account_collection,owner_id) REFERENCES mcp_records(collection,record_key) ON DELETE CASCADE,
    FOREIGN KEY (account_collection,recipient_id) REFERENCES mcp_records(collection,record_key) ON DELETE CASCADE,
    CHECK (recipient_id IS NULL OR recipient_id <> owner_id),
    job_id uuid NOT NULL, job_title text NOT NULL, company text NOT NULL, job_dates text NOT NULL,
    recipient_label text NOT NULL, invite_hash text, withdrawal_hash text,
    state text NOT NULL DEFAULT 'pending' CHECK (state IN ('pending','submitted','declined','cancelled','withdrawn')),
    attached boolean NOT NULL DEFAULT true, visible boolean NOT NULL DEFAULT false, decided boolean NOT NULL DEFAULT false,
    author_name text, author_role text, body text, revision uuid NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
    CHECK (NOT visible OR (attached AND state='submitted' AND body IS NOT NULL))
  )`;
  await tx`CREATE INDEX IF NOT EXISTS mcp_rec_owner ON mcp_recommendations(owner_id,job_id,created_at)`;
  await tx`CREATE INDEX IF NOT EXISTS mcp_rec_recipient ON mcp_recommendations(recipient_id,state)`;
}
