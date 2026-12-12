import "server-only";
import type { Sql, TransactionSql } from "postgres";
import { getCurrentAccount } from "./auth";
import { database } from "./database";
import { withWriteTransaction } from "./store";
import { messagePageSize, type DirectMessage, type MessageInbox, type MessageThread, type Peer } from "./message-types";
import { MessageError, messageText, validMessageHandle, validMessageId, validMessageToken } from "./message-validation";

type Client = Sql | TransactionSql;

// Every private read selects the authenticated member's currently accepted pairs.
// Historical messages stay tied to immutable account IDs across dealership moves.
function acceptedPeers(sql: Client, actor: string) {
  return sql`SELECT edge.pair_key, edge.revision, profile.record_key AS peer_id,
      profile.document->>'handle' AS handle, profile.document->'draft'->>'name' AS name,
      profile.document->>'photo' AS photo
    FROM mcp_connections edge JOIN mcp_records profile
      ON profile.collection='profiles' AND profile.record_key =
        CASE WHEN edge.sender=${actor} THEN edge.recipient ELSE edge.sender END
    WHERE edge.status='connected' AND (edge.sender=${actor} OR edge.recipient=${actor})
      AND EXISTS (SELECT 1 FROM mcp_records own WHERE own.collection='profiles' AND own.record_key=${actor})`;
}

type MessageRow = {
  id: string | null;
  body: string | null;
  mine: boolean | null;
  sent_at: Date | null;
  is_read: boolean | null;
};
function asMessage(row: MessageRow): DirectMessage | null {
  if (row.id === null || row.body === null || row.sent_at === null) return null;
  return { id: row.id, text: row.body, mine: Boolean(row.mine), read: Boolean(row.is_read), sentAt: row.sent_at.toISOString() };
}

function asPeer(row: Peer): Peer {
  return { handle: row.handle, name: row.name, photo: row.photo };
}

export async function getMessageInbox(): Promise<MessageInbox> {
  const actor = await getCurrentAccount();
  if (!actor) return { viewer: "guest", threads: [] };
  const sql = await database();
  const rows = await sql<(Peer & MessageRow & { unread: number })[]>`
    WITH peers AS (${acceptedPeers(sql, actor.id)})
    SELECT peers.handle, peers.name, peers.photo, latest.id::text, latest.body, latest.sent_at,
      latest.sender=${actor.id} AS mine,
      latest.recipient=${actor.id} AND latest.read_at IS NOT NULL AS is_read,
      (SELECT count(*)::int FROM mcp_messages m WHERE m.pair_key=peers.pair_key
        AND m.recipient=${actor.id} AND m.read_at IS NULL) AS unread
    FROM peers LEFT JOIN LATERAL (
      SELECT id, body, sent_at, sender, recipient, read_at FROM mcp_messages m
      WHERE m.pair_key=peers.pair_key ORDER BY m.id DESC LIMIT 1
    ) latest ON TRUE
    ORDER BY latest.id DESC NULLS LAST, lower(peers.name), peers.handle`;
  return {
    viewer: "member",
    threads: rows.map(row => ({ peer: asPeer(row), latest: asMessage(row), unread: row.unread })),
  };
}

export async function getUnreadMessageCount(accountId: string) {
  const sql = await database();
  const [row] = await sql<{ total: number }[]>`
    SELECT count(*)::int AS total FROM mcp_messages m
    JOIN (${acceptedPeers(sql, accountId)}) peer ON peer.pair_key=m.pair_key
    WHERE m.recipient=${accountId} AND m.read_at IS NULL`;
  return row.total;
}

export async function getMessageThread(handle: string, before?: string): Promise<MessageThread | null> {
  if (!validMessageHandle(handle) || (before !== undefined && !validMessageId(before))) return null;
  const actor = await getCurrentAccount();
  if (!actor) return null;
  const sql = await database();
  const rows = await sql<(Peer & MessageRow & { revision: string })[]>`
    WITH peers AS (${acceptedPeers(sql, actor.id)})
    SELECT peers.handle, peers.name, peers.photo, peers.revision,
      m.id::text, m.body, m.sent_at, m.sender=${actor.id} AS mine,
      m.recipient=${actor.id} AND m.read_at IS NOT NULL AS is_read
    FROM peers LEFT JOIN LATERAL (
      SELECT id, body, sent_at, sender, recipient, read_at FROM mcp_messages page
      WHERE page.pair_key=peers.pair_key ${before ? sql`AND page.id < ${before}::bigint` : sql``}
      ORDER BY page.id DESC LIMIT ${messagePageSize + 1}
    ) m ON TRUE
    WHERE peers.handle=${handle}
    ORDER BY m.id DESC`;
  if (!rows.length) return null;
  const messages = rows.slice(0, messagePageSize).map(asMessage).filter((message): message is DirectMessage => message !== null).reverse();
  return { peer: asPeer(rows[0]), revision: rows[0].revision, messages, olderCursor: rows.length > messagePageSize ? messages[0].id : null };
}

export async function sendPrivateMessage(actorId: string, handle: string, revision: string, clientId: string, rawText: unknown) {
  if (!validMessageHandle(handle) || !validMessageToken(revision) || !validMessageToken(clientId)) {
    throw new MessageError("Open the conversation again and retry.");
  }
  const text = messageText(rawText);
  return withWriteTransaction(async tx => {
    const [peer] = await tx<{ peer_id: string }[]>`
      SELECT p.peer_id FROM (${acceptedPeers(tx, actorId)}) p
      WHERE p.handle=${handle} AND p.revision=${revision}::uuid`;
    if (!peer) throw new MessageError("An accepted connection is required. Refresh the conversation.");
    const [existing] = await tx<{ id: string; recipient: string; body: string }[]>`
      SELECT id::text, recipient, body FROM mcp_messages WHERE sender=${actorId} AND client_id=${clientId}::uuid`;
    if (existing) {
      if (existing.recipient !== peer.peer_id || existing.body !== text) {
        throw new MessageError("This draft changed after it was sent. Open a new draft.");
      }
      return existing.id;
    }
    const [usage] = await tx<{ minute: number; day: number }[]>`
      SELECT count(*) FILTER (WHERE sent_at >= now()-interval '1 minute')::int AS minute, count(*)::int AS day
      FROM mcp_messages WHERE sender=${actorId} AND sent_at >= now()-interval '1 day'`;
    if (usage.minute >= 30 || usage.day >= 500) {
      throw new MessageError("You’ve reached the message limit. Please try again later.");
    }
    const [message] = await tx<{ id: string }[]>`
      INSERT INTO mcp_messages (sender,recipient,client_id,body) VALUES (${actorId},${peer.peer_id},${clientId}::uuid,${text})
      RETURNING id::text`;
    return message.id;
  });
}

export async function readThroughMessage(actorId: string, handle: string, revision: string, throughId: string) {
  if (!validMessageHandle(handle) || !validMessageToken(revision) || !validMessageId(throughId)) return;
  await withWriteTransaction(async tx => {
    await tx`WITH peer AS (
        SELECT pair_key FROM (${acceptedPeers(tx, actorId)}) p WHERE handle=${handle} AND revision=${revision}::uuid
      ), seen AS (
        SELECT m.id, m.pair_key FROM mcp_messages m JOIN peer ON peer.pair_key=m.pair_key
        WHERE m.id=${throughId}::bigint AND m.recipient=${actorId}
      )
      UPDATE mcp_messages m SET read_at=now() FROM seen WHERE m.pair_key=seen.pair_key
      AND m.recipient=${actorId} AND m.id<=seen.id AND m.read_at IS NULL`;
  });
}
