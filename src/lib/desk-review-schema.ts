import { randomBytes } from "node:crypto";
import type { TransactionSql } from "postgres";

export async function ensureDeskReviewSchema(tx: TransactionSql) {
  await tx`CREATE TABLE IF NOT EXISTS mcp_desk_review_key (
    singleton boolean PRIMARY KEY CHECK(singleton), key text NOT NULL
  )`;
  await tx`INSERT INTO mcp_desk_review_key VALUES (true, ${randomBytes(32).toString("hex")}) ON CONFLICT DO NOTHING`;
  await tx`CREATE TABLE IF NOT EXISTS mcp_desk_review_requests (
    id uuid PRIMARY KEY, client_id uuid NOT NULL, tent_code text NOT NULL REFERENCES mcp_desk_tents(public_code) ON DELETE CASCADE,
    method text NOT NULL DEFAULT 'email' CHECK (method IN ('email','code')),
    owner_id text NOT NULL, account_collection text GENERATED ALWAYS AS ('accounts'::text) STORED,
    author_key text, token_hash text, retry_hash text, name text, rating integer CHECK (rating BETWEEN 1 AND 5), body text,
    created_at timestamptz NOT NULL DEFAULT now(), expires_at timestamptz NOT NULL, sent_at timestamptz, confirmed_at timestamptz,
    UNIQUE(tent_code,client_id), FOREIGN KEY(account_collection,owner_id) REFERENCES mcp_records(collection,record_key) ON DELETE CASCADE,
    CHECK ((confirmed_at IS NULL AND token_hash IS NOT NULL AND author_key IS NOT NULL AND name IS NOT NULL AND rating IS NOT NULL AND body IS NOT NULL)
      OR (confirmed_at IS NOT NULL AND token_hash IS NULL AND name IS NULL AND rating IS NULL AND body IS NULL))
  )`;
  await tx`ALTER TABLE mcp_desk_review_requests ADD COLUMN IF NOT EXISTS retry_hash text`;
  await tx`CREATE INDEX IF NOT EXISTS mcp_desk_review_pending_expiry ON mcp_desk_review_requests(expires_at) WHERE confirmed_at IS NULL`;
  await tx`CREATE INDEX IF NOT EXISTS mcp_desk_review_confirmed_author ON mcp_desk_review_requests(owner_id,author_key,confirmed_at DESC) WHERE author_key IS NOT NULL AND confirmed_at IS NOT NULL`;
  await tx`CREATE INDEX IF NOT EXISTS mcp_desk_review_tent ON mcp_desk_review_requests(tent_code,confirmed_at)`;
  await tx`CREATE TABLE IF NOT EXISTS mcp_desk_review_codes (
    tent_code text NOT NULL REFERENCES mcp_desk_tents(public_code) ON DELETE CASCADE,
    owner_id text NOT NULL, account_collection text GENERATED ALWAYS AS ('accounts'::text) STORED,
    code_hash text NOT NULL, expires_at timestamptz NOT NULL, PRIMARY KEY(tent_code,code_hash),
    FOREIGN KEY(account_collection,owner_id) REFERENCES mcp_records(collection,record_key) ON DELETE CASCADE
  )`;
  await tx`DO $migration$ BEGIN
    IF EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='mcp_desk_review_codes'::regclass
      AND conname='mcp_desk_review_codes_pkey' AND cardinality(conkey)=1) THEN
      ALTER TABLE mcp_desk_review_codes DROP CONSTRAINT mcp_desk_review_codes_pkey;
      ALTER TABLE mcp_desk_review_codes ADD PRIMARY KEY(tent_code,code_hash);
    END IF;
  END $migration$`;
  await tx`CREATE TABLE IF NOT EXISTS mcp_desk_review_limits (key text PRIMARY KEY, until_at timestamptz NOT NULL, attempts integer NOT NULL)`;
}
