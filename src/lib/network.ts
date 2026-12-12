import "server-only";
import { randomUUID } from "node:crypto";
import type { Sql, TransactionSql } from "postgres";
import { getCurrentAccount } from "./auth";
import { database } from "./database";
import { readByField, readDocument, withWriteTransaction } from "./store";
import type { Connection, ConnectionAction, MemberNetwork, NetworkPerson, Relationship } from "./connection-types";
import { ConnectionError, dailyRequestLimit, decideConnection, inboxLimit, pairKey, relationshipTo } from "./connection-workflow";

type StoredConnection = Omit<Connection, "changedAt"> & { changed_at: Date };

async function findConnection(sql: Sql | TransactionSql, a: string, b: string): Promise<Connection | null> {
  const [row] = await sql<StoredConnection[]>`
    SELECT sender, recipient, status, revision, changed_at FROM mcp_connections WHERE pair_key=${pairKey(a, b)}`;
  return row ? { ...row, changedAt: row.changed_at.getTime() } : null;
}

export async function getRelationship(targetHandle: string): Promise<{ status: Relationship; revision: string }> {
  const account = await getCurrentAccount();
  if (!account) return { status: "guest", revision: "" };
  if (targetHandle === account.handle) return { status: "self", revision: "" };
  const [ownProfile, targets] = await Promise.all([
    readDocument("profiles", account.id), readByField("profiles", "handle", targetHandle),
  ]);
  if (!ownProfile) return { status: "unpublished", revision: "" };
  if (!targets[0]) return { status: "none", revision: "" };
  const edge = await findConnection(await database(), account.id, targets[0].accountId);
  const status = relationshipTo(account.id, edge);
  return { status, revision: status === "none" ? "" : edge!.revision };
}

export async function getNetwork(): Promise<MemberNetwork> {
  const account = await getCurrentAccount();
  const network: MemberNetwork = { viewer: "guest", incoming: [], outgoing: [], connections: [] };
  if (!account) return network;
  if (!(await readDocument("profiles", account.id))) return { ...network, viewer: "unpublished" };
  network.viewer = "published";
  const sql = await database();
  type NetworkRow = Omit<NetworkPerson, "changedAt"> & { sender: string; status: "pending" | "connected"; changed_at: Date };
  const rows = await sql<NetworkRow[]>`
    SELECT edge.sender, edge.status, edge.revision, edge.changed_at,
      profile.document->>'handle' AS handle, profile.document->>'photo' AS photo,
      profile.document->'draft'->>'name' AS name, profile.document->'draft'->>'role' AS role,
      profile.document->'draft'->>'dealership' AS dealership
    FROM mcp_connections edge
    JOIN mcp_records profile ON profile.collection='profiles' AND profile.record_key =
      CASE WHEN edge.sender=${account.id} THEN edge.recipient ELSE edge.sender END
    WHERE (edge.sender=${account.id} OR edge.recipient=${account.id})
      AND edge.status IN ('pending','connected')
    ORDER BY edge.changed_at DESC, edge.pair_key`;
  for (const { sender, status, changed_at, ...person } of rows) {
    const list = status === "connected" ? network.connections : sender === account.id ? network.outgoing : network.incoming;
    list.push({ ...person, changedAt: changed_at.getTime() });
  }
  return network;
}

async function checkNewRequestLimits(tx: TransactionSql, sender: string, recipient: string, now: Date) {
  const [inbox] = await tx<{ count: number }[]>`SELECT count(*)::int AS count FROM mcp_connections
    WHERE recipient=${recipient} AND status='pending'`;
  if (inbox.count >= inboxLimit) throw new ConnectionError("This member’s request inbox is full. Please try again later.");
  // The budget counts each new send even if a member immediately cancels it.
  const [limit] = await tx`INSERT INTO mcp_connection_limits(member_id, since, requests) VALUES (${sender}, ${now}, 1)
    ON CONFLICT (member_id) DO UPDATE SET
      since=CASE WHEN mcp_connection_limits.since <= excluded.since - interval '1 day' THEN excluded.since ELSE mcp_connection_limits.since END,
      requests=CASE WHEN mcp_connection_limits.since <= excluded.since - interval '1 day' THEN 1 ELSE mcp_connection_limits.requests + 1 END
    WHERE mcp_connection_limits.since <= excluded.since - interval '1 day' OR mcp_connection_limits.requests < ${dailyRequestLimit}
    RETURNING requests`;
  if (!limit) throw new ConnectionError("You’ve reached today’s connection request limit. Try again tomorrow.");
}

export async function updateConnection(actorId: string, targetHandle: string, action: ConnectionAction, revision: string) {
  return withWriteTransaction(async tx => {
    // Both published profiles must still belong to active accounts inside the write transaction.
    const members = await tx<{ id: string; handle: string }[]>`
      SELECT profile.record_key AS id, profile.document->>'handle' AS handle FROM mcp_records profile
      JOIN mcp_records account ON account.collection='accounts' AND account.record_key=profile.record_key
      WHERE profile.collection='profiles' AND (profile.record_key=${actorId} OR profile.document->>'handle'=${targetHandle})`;
    if (!members.some(person => person.id === actorId))
      throw new ConnectionError("Publish your profile before connecting with members.");
    const target = members.find(person => person.handle === targetHandle);
    if (!target) throw new ConnectionError("This member profile is unavailable.");
    const key = pairKey(actorId, target.id);
    const edge = await findConnection(tx, actorId, target.id);
    const now = new Date();
    const decision = decideConnection(actorId, target.id, action, revision, edge, now.getTime());

    switch (decision.change) {
      case "request":
        await checkNewRequestLimits(tx, actorId, target.id, now);
        await tx`INSERT INTO mcp_connections(pair_key,sender,recipient,status,revision,changed_at)
          VALUES (${key},${actorId},${target.id},'pending',${randomUUID()},${now})
          ON CONFLICT(pair_key) DO UPDATE SET sender=excluded.sender, recipient=excluded.recipient,
          status='pending', revision=excluded.revision, changed_at=excluded.changed_at`;
        break;
      case "accept":
      case "decline":
        await tx`UPDATE mcp_connections SET status=${decision.change === "accept" ? "connected" : "declined"},
          revision=${randomUUID()}, changed_at=${now} WHERE pair_key=${key}`;
        break;
      case "remove":
        await tx`DELETE FROM mcp_connections WHERE pair_key=${key}`;
        break;
    }
    return decision.message;
  });
}

export async function countIncomingRequests(accountId: string) {
  const sql = await database();
  const [row] = await sql<{ count: number }[]>`
    SELECT count(*)::int AS count FROM mcp_connections WHERE recipient=${accountId} AND status='pending'`;
  return row.count;
}
