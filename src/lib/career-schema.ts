import type { TransactionSql } from "postgres";

export async function ensureCareerSchema(tx: TransactionSql) {
  await tx`CREATE TABLE IF NOT EXISTS mcp_jobs (
    id uuid PRIMARY KEY, owner_id text NOT NULL,
    account_collection text GENERATED ALWAYS AS ('accounts'::text) STORED,
    title text NOT NULL, dealership text NOT NULL, department text NOT NULL, location text NOT NULL,
    pay_plan text NOT NULL, schedule text NOT NULL, brands text NOT NULL DEFAULT '', description text NOT NULL,
    status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','closed')),
    revision uuid NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
    FOREIGN KEY (account_collection,owner_id) REFERENCES mcp_records(collection,record_key) ON DELETE CASCADE
  )`;
  await tx`CREATE INDEX IF NOT EXISTS mcp_jobs_board ON mcp_jobs(status,created_at DESC,id)`;
  await tx`CREATE INDEX IF NOT EXISTS mcp_jobs_owner ON mcp_jobs(owner_id,created_at DESC)`;
  await tx`CREATE TABLE IF NOT EXISTS mcp_job_responses (
    id uuid PRIMARY KEY, job_id uuid NOT NULL REFERENCES mcp_jobs(id) ON DELETE CASCADE,
    applicant_id text NOT NULL, account_collection text GENERATED ALWAYS AS ('accounts'::text) STORED,
    note text NOT NULL, reply text NOT NULL DEFAULT '',
    status text NOT NULL DEFAULT 'submitted' CHECK (status IN ('submitted','reviewing','notSelected','withdrawn')),
    revision uuid NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (job_id, applicant_id),
    FOREIGN KEY (account_collection,applicant_id) REFERENCES mcp_records(collection,record_key) ON DELETE CASCADE
  )`;
  // Keep hiring actions separate from an applicant editing their own introduction.
  const [schema] = await tx`SELECT EXISTS (SELECT 1 FROM pg_attribute
    WHERE attrelid='mcp_job_responses'::regclass AND attname='hiring_updated_at' AND NOT attisdropped) AS ready`;
  if (!schema.ready) {
    await tx`ALTER TABLE mcp_job_responses ADD COLUMN hiring_updated_at timestamptz`;
    await tx`UPDATE mcp_job_responses SET hiring_updated_at=updated_at
      WHERE status IN ('reviewing','notSelected') OR reply<>''`;
  }
  await tx`CREATE INDEX IF NOT EXISTS mcp_job_responses_member ON mcp_job_responses(applicant_id,updated_at DESC)`;
}
