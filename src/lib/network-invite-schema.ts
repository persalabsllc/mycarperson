import type { TransactionSql } from "postgres";

export async function ensureNetworkInviteSchema(tx: TransactionSql) {
  await tx`CREATE TABLE IF NOT EXISTS mcp_network_invites (
    id uuid PRIMARY KEY, token_hash text NOT NULL UNIQUE, owner_id text NOT NULL, recipient_id text,
    label text NOT NULL CHECK (char_length(label)<=64), state text NOT NULL DEFAULT 'open'
      CHECK (state IN ('open','accepted','declined','revoked')), created_at timestamptz NOT NULL DEFAULT now(),
    expires_at timestamptz NOT NULL DEFAULT (now()+interval '14 days'),
    account_collection text GENERATED ALWAYS AS ('accounts'::text) STORED,
    CHECK ((state IN ('accepted','declined'))=(recipient_id IS NOT NULL)),
    CHECK (recipient_id IS DISTINCT FROM owner_id),
    FOREIGN KEY(account_collection,owner_id) REFERENCES mcp_records(collection,record_key) ON DELETE CASCADE,
    FOREIGN KEY(account_collection,recipient_id) REFERENCES mcp_records(collection,record_key) ON DELETE CASCADE
  )`;
  await tx`CREATE INDEX IF NOT EXISTS mcp_net_invite_owner ON mcp_network_invites(owner_id,created_at DESC)`;
  await tx`CREATE INDEX IF NOT EXISTS mcp_net_invite_recipient ON mcp_network_invites(recipient_id) WHERE recipient_id IS NOT NULL`;
  await tx`CREATE TABLE IF NOT EXISTS mcp_network_invite_intents (
    member_id text PRIMARY KEY, invite_id uuid NOT NULL REFERENCES mcp_network_invites(id) ON DELETE CASCADE,
    account_collection text GENERATED ALWAYS AS ('accounts'::text) STORED,
    FOREIGN KEY(account_collection,member_id) REFERENCES mcp_records(collection,record_key) ON DELETE CASCADE
  )`;
  await tx`CREATE INDEX IF NOT EXISTS mcp_net_invite_intent_link ON mcp_network_invite_intents(invite_id)`;
}
