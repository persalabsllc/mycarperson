import type { TransactionSql } from "postgres";

export async function ensureDeskTentSchema(tx: TransactionSql) {
  await tx`CREATE TABLE IF NOT EXISTS mcp_desk_batches (
    id uuid PRIMARY KEY, label text NOT NULL, kit_count integer NOT NULL CHECK(kit_count BETWEEN 1 AND 1000),
    created_by text, private_reprint boolean NOT NULL DEFAULT true, created_at timestamptz NOT NULL DEFAULT now()
  )`;
  // Only the moderator's private insert export reads this key. Ordinary inventory queries cannot return it.
  await tx`CREATE TABLE IF NOT EXISTS mcp_desk_batch_keys (
    batch_id uuid PRIMARY KEY REFERENCES mcp_desk_batches(id) ON DELETE CASCADE,
    print_key bytea NOT NULL CHECK(octet_length(print_key)=32)
  )`;
  await tx`CREATE TABLE IF NOT EXISTS mcp_desk_tents (
    public_code text PRIMARY KEY CHECK(public_code ~ '^[A-Za-z0-9_-]{24}$'),
    batch_id uuid NOT NULL REFERENCES mcp_desk_batches(id), position integer NOT NULL CHECK(position>0),
    status text NOT NULL CHECK(status IN ('stock','assigned','shipped','claimed','void')),
    claim_hash text CHECK(claim_hash ~ '^[a-f0-9]{64}$'), expires_at timestamptz NOT NULL,
    bound_id text, owner_id text, claimed_at timestamptz, shipped_at timestamptz, retired_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(batch_id,position),
    CHECK((status IN ('stock','assigned','shipped'))=(claim_hash IS NOT NULL)),
    CHECK(status<>'claimed' OR (owner_id IS NOT NULL AND claimed_at IS NOT NULL)),
    CHECK((status='void')=(retired_at IS NOT NULL))
  )`;
  await tx`CREATE INDEX IF NOT EXISTS mcp_desk_tent_bound ON mcp_desk_tents(bound_id) WHERE bound_id IS NOT NULL`;
  await tx`CREATE INDEX IF NOT EXISTS mcp_desk_tent_owner ON mcp_desk_tents(owner_id) WHERE owner_id IS NOT NULL`;
  await tx`CREATE TABLE IF NOT EXISTS mcp_desk_requests (
    id uuid PRIMARY KEY, member_id text NOT NULL, client_id uuid NOT NULL,
    status text NOT NULL CHECK(status IN ('requested','assigned','shipped','canceled')),
    address jsonb, tent_code text UNIQUE REFERENCES mcp_desk_tents(public_code), created_at timestamptz NOT NULL DEFAULT now(),
    shipped_at timestamptz, UNIQUE(member_id,client_id),
    CHECK((status IN ('requested','assigned'))=(address IS NOT NULL)),
    account_collection text GENERATED ALWAYS AS ('accounts'::text) STORED,
    FOREIGN KEY(account_collection,member_id) REFERENCES mcp_records(collection,record_key) ON DELETE CASCADE
  )`;
  await tx`CREATE UNIQUE INDEX IF NOT EXISTS mcp_desk_open_request ON mcp_desk_requests(member_id)
    WHERE status IN ('requested','assigned')`;
  await tx`CREATE INDEX IF NOT EXISTS mcp_desk_request_queue ON mcp_desk_requests(status,created_at,id)`;
  // Keep the physical card retired when its owner closes their account. Never return it to stock.
  await tx`DO $migration$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgrelid='mcp_records'::regclass AND tgname='mcp_desk_account_closed') THEN
      CREATE OR REPLACE FUNCTION mcp_desk_account_closed() RETURNS trigger LANGUAGE plpgsql AS $fn$
        BEGIN
          UPDATE mcp_desk_tents SET status='void',claim_hash=NULL,retired_at=coalesce(retired_at,now()),bound_id=NULL,owner_id=NULL
          WHERE bound_id=OLD.record_key OR owner_id=OLD.record_key;
          UPDATE mcp_desk_batches SET created_by=NULL WHERE created_by=OLD.record_key;
          RETURN NULL;
        END $fn$;
      CREATE TRIGGER mcp_desk_account_closed AFTER DELETE ON mcp_records FOR EACH ROW
        WHEN (OLD.collection='accounts') EXECUTE FUNCTION mcp_desk_account_closed();
    END IF;
  END $migration$`;
}
