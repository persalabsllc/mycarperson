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
  // Existing installations have a text-only content check. Introduce the photo
  // column and replace that check atomically so older updates remain valid.
  await tx`DO $migration$
    BEGIN
      IF NOT EXISTS (SELECT 1 FROM pg_attribute
        WHERE attrelid='mcp_feed_items'::regclass AND attname='photo_digest' AND NOT attisdropped) THEN
        ALTER TABLE mcp_feed_items ADD COLUMN photo_digest text, ADD COLUMN photo_alt text;
        ALTER TABLE mcp_feed_items DROP CONSTRAINT mcp_feed_items_check;
        ALTER TABLE mcp_feed_items ADD CONSTRAINT mcp_feed_valid_content CHECK (
          (photo_alt IS NULL OR (photo_digest IS NOT NULL AND char_length(photo_alt) BETWEEN 1 AND 250))
          AND (photo_digest IS NULL OR (kind='update' AND deleted_at IS NULL AND photo_digest ~ '^[0-9a-f]{64}$'))
          AND (
            (kind='update' AND job_id IS NULL AND original_id IS NULL AND char_length(body)<=1200
              AND (deleted_at IS NOT NULL OR body<>'' OR photo_digest IS NOT NULL)) OR
            (kind='shared-job' AND job_id IS NOT NULL AND original_id IS NULL AND char_length(body)<=500) OR
            (kind='shared-update' AND job_id IS NULL AND original_id IS NOT NULL AND original_id<>id AND char_length(body)<=500)
          )
        );
      END IF;
    END;
  $migration$`;
  await tx`CREATE TABLE IF NOT EXISTS mcp_feed_photos (
    post_id uuid PRIMARY KEY REFERENCES mcp_feed_items(id) ON DELETE CASCADE,
    jpeg bytea NOT NULL CHECK (octet_length(jpeg) BETWEEN 1 AND 650000)
  )`;
  await tx`CREATE UNIQUE INDEX IF NOT EXISTS mcp_feed_one_job_share
    ON mcp_feed_items(author_id,job_id) WHERE job_id IS NOT NULL AND deleted_at IS NULL`;
  await tx`CREATE UNIQUE INDEX IF NOT EXISTS mcp_feed_one_update_share
    ON mcp_feed_items(author_id,original_id) WHERE original_id IS NOT NULL AND deleted_at IS NULL`;
  await tx`CREATE INDEX IF NOT EXISTS mcp_feed_author_chronology ON mcp_feed_items(author_id,created_at DESC,id DESC)`;
  await tx`CREATE INDEX IF NOT EXISTS mcp_feed_job ON mcp_feed_items(job_id) WHERE job_id IS NOT NULL`;
  await tx`CREATE INDEX IF NOT EXISTS mcp_feed_original ON mcp_feed_items(original_id) WHERE original_id IS NOT NULL`;
}
