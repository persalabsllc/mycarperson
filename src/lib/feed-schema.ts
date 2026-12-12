import type { TransactionSql } from "postgres";

export async function ensureFeedSchema(tx: TransactionSql) {
  await tx`CREATE TABLE IF NOT EXISTS mcp_feed_items (
    id uuid PRIMARY KEY, author_id text NOT NULL,
    account_collection text GENERATED ALWAYS AS ('accounts'::text) STORED,
    client_id uuid NOT NULL, kind text NOT NULL, body text NOT NULL,
    job_id uuid REFERENCES mcp_jobs(id) ON DELETE CASCADE,
    original_id uuid REFERENCES mcp_feed_items(id) ON DELETE CASCADE,
    created_at timestamptz NOT NULL DEFAULT now(), deleted_at timestamptz,
    UNIQUE(author_id,client_id),
    CHECK (
      (kind='update' AND job_id IS NULL AND original_id IS NULL AND
        (deleted_at IS NOT NULL OR char_length(body) BETWEEN 1 AND 1200)) OR
      (kind='shared-job' AND job_id IS NOT NULL AND original_id IS NULL AND char_length(body)<=500) OR
      (kind='shared-update' AND job_id IS NULL AND original_id IS NOT NULL AND original_id<>id AND char_length(body)<=500)
    ),
    FOREIGN KEY (account_collection,author_id) REFERENCES mcp_records(collection,record_key) ON DELETE CASCADE
  )`;
  await tx`CREATE UNIQUE INDEX IF NOT EXISTS mcp_feed_one_job_share
    ON mcp_feed_items(author_id,job_id) WHERE job_id IS NOT NULL AND deleted_at IS NULL`;
  await tx`CREATE UNIQUE INDEX IF NOT EXISTS mcp_feed_one_update_share
    ON mcp_feed_items(author_id,original_id) WHERE original_id IS NOT NULL AND deleted_at IS NULL`;
  await tx`CREATE INDEX IF NOT EXISTS mcp_feed_author_chronology ON mcp_feed_items(author_id,created_at DESC,id DESC)`;
  await tx`CREATE INDEX IF NOT EXISTS mcp_feed_job ON mcp_feed_items(job_id) WHERE job_id IS NOT NULL`;
  await tx`CREATE INDEX IF NOT EXISTS mcp_feed_original ON mcp_feed_items(original_id) WHERE original_id IS NOT NULL`;
}
