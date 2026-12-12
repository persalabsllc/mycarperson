import type { TransactionSql } from "postgres";

export async function ensureCustomerIntroSchema(tx: TransactionSql) {
  await tx`CREATE TABLE IF NOT EXISTS mcp_customer_intros (
    id uuid PRIMARY KEY, owner_id text NOT NULL, client_id uuid NOT NULL,
    account_collection text GENERATED ALWAYS AS ('accounts'::text) STORED,
    name text NOT NULL, method text NOT NULL, contact text NOT NULL, need text NOT NULL,
    status text NOT NULL DEFAULT 'new' CHECK(status IN ('new','contacted','resolved','deleted')),
    revision uuid NOT NULL, created_at timestamptz NOT NULL DEFAULT now(),
    consented_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
    CHECK ((status='deleted' AND name='' AND method='' AND contact='' AND need='') OR
      (status<>'deleted' AND method IN ('email','call','text') AND char_length(name) BETWEEN 1 AND 80
        AND char_length(contact) BETWEEN 3 AND 254 AND char_length(need) BETWEEN 5 AND 800)),
    FOREIGN KEY(account_collection,owner_id) REFERENCES mcp_records(collection,record_key) ON DELETE CASCADE,
    UNIQUE(owner_id,client_id)
  )`;
  await tx`CREATE INDEX IF NOT EXISTS mcp_customer_intros_owner ON mcp_customer_intros(owner_id,created_at DESC,id)`;
  await tx`CREATE INDEX IF NOT EXISTS mcp_customer_intros_expiry ON mcp_customer_intros(created_at)`;
  await tx`CREATE TABLE IF NOT EXISTS mcp_customer_intro_limits (
    key text PRIMARY KEY, since timestamptz NOT NULL DEFAULT now(), submissions integer NOT NULL
  )`;
}
