import type { TransactionSql } from "postgres";

export async function ensureReferralSchema(tx: TransactionSql) {
  await tx`CREATE TABLE IF NOT EXISTS mcp_job_referrals (
    id uuid PRIMARY KEY, job_id uuid NOT NULL REFERENCES mcp_jobs(id) ON DELETE CASCADE,
    referrer_id text NOT NULL, candidate_id text NOT NULL, connection_revision uuid NOT NULL,
    account_collection text GENERATED ALWAYS AS ('accounts'::text) STORED,
    state text NOT NULL CHECK (state IN ('pending','introduced','declined','cancelled','withdrawn')),
    note text NOT NULL CHECK (char_length(note)<=800),
    candidate_note text NOT NULL DEFAULT '' CHECK (char_length(candidate_note)<=800),
    revision uuid NOT NULL, created_at timestamptz NOT NULL DEFAULT now(),
    CHECK (candidate_id<>referrer_id), UNIQUE (job_id,referrer_id,candidate_id),
    FOREIGN KEY (account_collection,referrer_id) REFERENCES mcp_records(collection,record_key) ON DELETE CASCADE,
    FOREIGN KEY (account_collection,candidate_id) REFERENCES mcp_records(collection,record_key) ON DELETE CASCADE
  )`;
  const [schema] = await tx`SELECT EXISTS (SELECT 1 FROM pg_attribute
    WHERE attrelid='mcp_job_referrals'::regclass AND attname='introduced_at' AND NOT attisdropped) AS ready`;
  if (!schema.ready) await tx`ALTER TABLE mcp_job_referrals ADD COLUMN introduced_at timestamptz`;
  await tx`CREATE INDEX IF NOT EXISTS mcp_referral_incoming ON mcp_job_referrals(candidate_id,created_at DESC)`;
  await tx`CREATE INDEX IF NOT EXISTS mcp_referral_outgoing ON mcp_job_referrals(referrer_id,created_at DESC)`;
  await tx`CREATE UNIQUE INDEX IF NOT EXISTS mcp_referral_introduction ON mcp_job_referrals(job_id,candidate_id) WHERE state='introduced'`;
}
