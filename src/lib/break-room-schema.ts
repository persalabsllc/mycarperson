import type { TransactionSql } from "postgres";

export async function breakRoomSchema(tx: TransactionSql) {
  await tx`CREATE TABLE IF NOT EXISTS mcp_break_rooms (
    id uuid PRIMARY KEY, name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 80),
    created_at timestamptz NOT NULL DEFAULT now()
  )`;
  // The earliest remaining membership owns the room, including after an account closure.
  await tx`CREATE TABLE IF NOT EXISTS mcp_break_room_members (
    room_id uuid NOT NULL REFERENCES mcp_break_rooms(id) ON DELETE CASCADE, account_id text NOT NULL,
    ordinal bigint GENERATED ALWAYS AS IDENTITY, PRIMARY KEY(room_id,account_id),
    profile_collection text GENERATED ALWAYS AS ('profiles'::text) STORED,
    FOREIGN KEY(profile_collection,account_id) REFERENCES mcp_records(collection,record_key) ON DELETE CASCADE
  )`;
  await tx`CREATE INDEX IF NOT EXISTS mcp_break_member_rooms ON mcp_break_room_members(account_id,room_id)`;
  await tx`CREATE INDEX IF NOT EXISTS mcp_break_owner ON mcp_break_room_members(room_id,ordinal)`;
  // Delete orphaned rooms and attachments even when the final member closes their account.
  await tx`DO $migration$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgrelid='mcp_break_room_members'::regclass
      AND tgname='mcp_cleanup_empty_break_room') THEN
      CREATE OR REPLACE FUNCTION mcp_cleanup_empty_break_room() RETURNS trigger LANGUAGE plpgsql AS $fn$
        BEGIN
          DELETE FROM mcp_break_rooms r WHERE r.id=OLD.room_id AND NOT EXISTS (
            SELECT 1 FROM mcp_break_room_members m WHERE m.room_id=r.id);
          RETURN NULL;
        END $fn$;
      CREATE TRIGGER mcp_cleanup_empty_break_room AFTER DELETE ON mcp_break_room_members
        FOR EACH ROW EXECUTE FUNCTION mcp_cleanup_empty_break_room();
    END IF;
  END $migration$`;
  await tx`CREATE TABLE IF NOT EXISTS mcp_break_room_invites (
    id uuid PRIMARY KEY, room_id uuid NOT NULL, inviter_id text NOT NULL, invited_id text NOT NULL,
    edge_revision uuid NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(room_id,invited_id),
    CHECK(inviter_id<>invited_id), profile_collection text GENERATED ALWAYS AS ('profiles'::text) STORED,
    FOREIGN KEY(room_id,inviter_id) REFERENCES mcp_break_room_members(room_id,account_id) ON DELETE CASCADE,
    FOREIGN KEY(profile_collection,invited_id) REFERENCES mcp_records(collection,record_key) ON DELETE CASCADE
  )`;
  await tx`CREATE INDEX IF NOT EXISTS mcp_break_incoming ON mcp_break_room_invites(invited_id,created_at DESC)`;
  await tx`CREATE TABLE IF NOT EXISTS mcp_break_room_posts (
    id uuid PRIMARY KEY, room_id uuid NOT NULL REFERENCES mcp_break_rooms(id) ON DELETE CASCADE,
    seq bigint GENERATED ALWAYS AS IDENTITY UNIQUE, author_id text NOT NULL, client_id uuid NOT NULL,
    kind text NOT NULL CHECK (kind IN ('message','post','job')), body text NOT NULL CHECK(char_length(body)<=4000),
    target_id uuid, created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(author_id,client_id),
    CHECK((kind='message')=(target_id IS NULL)), profile_collection text GENERATED ALWAYS AS ('profiles'::text) STORED,
    FOREIGN KEY(profile_collection,author_id) REFERENCES mcp_records(collection,record_key) ON DELETE CASCADE
  )`;
  await tx`CREATE INDEX IF NOT EXISTS mcp_break_room_history ON mcp_break_room_posts(room_id,seq DESC)`;
  await tx`CREATE TABLE IF NOT EXISTS mcp_break_room_media (
    post_id uuid PRIMARY KEY REFERENCES mcp_break_room_posts(id) ON DELETE CASCADE,
    filename text NOT NULL, mime text NOT NULL, bytes bytea NOT NULL CHECK(octet_length(bytes) BETWEEN 1 AND 3145728)
  )`;
}
