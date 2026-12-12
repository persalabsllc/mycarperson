import type { TransactionSql } from "postgres";

export async function ensureMessageSchema(tx: TransactionSql) {
  await tx`CREATE TABLE IF NOT EXISTS mcp_messages (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    sender text COLLATE "C" NOT NULL,
    recipient text COLLATE "C" NOT NULL,
    pair_key text GENERATED ALWAYS AS (least(sender,recipient) || ':' || greatest(sender,recipient)) STORED,
    account_collection text GENERATED ALWAYS AS ('accounts'::text) STORED,
    client_id uuid NOT NULL,
    body text NOT NULL CHECK (char_length(body) BETWEEN 1 AND 4000),
    sent_at timestamptz NOT NULL DEFAULT now(),
    read_at timestamptz,
    CHECK (sender <> recipient),
    UNIQUE (sender, client_id),
    FOREIGN KEY (account_collection, sender) REFERENCES mcp_records(collection, record_key) ON DELETE CASCADE,
    FOREIGN KEY (account_collection, recipient) REFERENCES mcp_records(collection, record_key) ON DELETE CASCADE
  )`;
  await tx`CREATE INDEX IF NOT EXISTS mcp_message_thread ON mcp_messages(pair_key,id DESC)`;
  await tx`CREATE INDEX IF NOT EXISTS mcp_message_unread ON mcp_messages(recipient,pair_key,id) WHERE read_at IS NULL`;
  await tx`CREATE INDEX IF NOT EXISTS mcp_message_recent_sends ON mcp_messages(sender,sent_at DESC)`;
  await tx`CREATE INDEX IF NOT EXISTS mcp_message_recipient ON mcp_messages(recipient)`;
}
