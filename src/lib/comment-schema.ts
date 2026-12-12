import type { TransactionSql } from "postgres";

export async function ensureCommentSchema(tx: TransactionSql) {
  // Only audience-neutral activity eligibility belongs in this view. The reader's
  // membership is checked by feedAudience in the same statement as each read.
  // Bootstrap is serialized by database(). Leave an existing view untouched on cold starts.
  const [schema] = await tx`SELECT to_regclass('mcp_feed_activities') IS NULL AS missing`;
  if (schema.missing) await tx`CREATE VIEW mcp_feed_activities AS
    SELECT f.id,f.kind,f.author_id,f.body,f.created_at,0 AS rank,f.job_id,f.original_id,
           original.author_id AS original_author_id
    FROM mcp_feed_items f
    JOIN mcp_records author ON author.collection='profiles' AND author.record_key=f.author_id
    LEFT JOIN mcp_jobs job ON job.id=f.job_id AND job.status='open'
    LEFT JOIN mcp_feed_items original ON original.id=f.original_id AND original.kind='update' AND original.deleted_at IS NULL
    WHERE f.deleted_at IS NULL
      AND (f.job_id IS NULL OR EXISTS (SELECT 1 FROM mcp_records p WHERE p.collection='profiles' AND p.record_key=job.owner_id))
      AND (f.original_id IS NULL OR (
        EXISTS (SELECT 1 FROM mcp_records p WHERE p.collection='profiles' AND p.record_key=original.author_id)
        AND EXISTS (SELECT 1 FROM mcp_connections c WHERE c.status='connected'
          AND c.pair_key=least(f.author_id COLLATE "C",original.author_id COLLATE "C") || ':' ||
                         greatest(f.author_id COLLATE "C",original.author_id COLLATE "C"))
      ))
    UNION ALL
    SELECT j.id,'job',j.owner_id,'',j.created_at,1,j.id,NULL::uuid,NULL::text
    FROM mcp_jobs j JOIN mcp_records p ON p.collection='profiles' AND p.record_key=j.owner_id
    WHERE j.status='open'`;
  await tx`CREATE TABLE IF NOT EXISTS mcp_feed_comments (
    id uuid PRIMARY KEY, seq bigint GENERATED ALWAYS AS IDENTITY UNIQUE NOT NULL,
    post_id uuid REFERENCES mcp_feed_items(id) ON DELETE CASCADE,
    job_id uuid REFERENCES mcp_jobs(id) ON DELETE CASCADE,
    parent_id uuid REFERENCES mcp_feed_comments(id) ON DELETE CASCADE,
    author_id text NOT NULL, account_collection text GENERATED ALWAYS AS ('accounts'::text) STORED,
    client_id uuid NOT NULL, body text NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), deleted_at timestamptz,
    CHECK (num_nonnulls(post_id,job_id)=1),
    CHECK (parent_id IS DISTINCT FROM id),
    CHECK ((deleted_at IS NULL AND char_length(body) BETWEEN 1 AND 800) OR (deleted_at IS NOT NULL AND body='')),
    UNIQUE (author_id,client_id),
    FOREIGN KEY (account_collection,author_id) REFERENCES mcp_records(collection,record_key) ON DELETE CASCADE
  )`;
  await tx`CREATE INDEX IF NOT EXISTS mcp_comments_post ON mcp_feed_comments(post_id,parent_id,seq DESC) WHERE post_id IS NOT NULL`;
  await tx`CREATE INDEX IF NOT EXISTS mcp_comments_job ON mcp_feed_comments(job_id,parent_id,seq DESC) WHERE job_id IS NOT NULL`;
  await tx`CREATE INDEX IF NOT EXISTS mcp_comments_replies ON mcp_feed_comments(parent_id,seq DESC) WHERE parent_id IS NOT NULL`;
  await tx`CREATE INDEX IF NOT EXISTS mcp_comments_recent ON mcp_feed_comments(author_id,created_at DESC)`;
}
