import "server-only";
import { randomUUID } from "node:crypto";
import type { Sql, TransactionSql } from "postgres";
import { cache } from "react";
import { getCurrentAccount } from "./auth";
import { database } from "./database";
import { withWriteTransaction } from "./store";
import {
  BreakRoomError,
  type RoomLobby,
  type RoomPerson,
  type RoomDetail,
  type RoomChoice,
} from "./break-room-types";
import { isRoomId, requireRoomId, roomName } from "./break-room-validation";
import { selectRoomPosts } from "./break-room-posts";

export { postToRoom, shareToRoom, getRoomMedia } from "./break-room-posts";

type Client = Sql | TransactionSql;

function contacts(sql: Client, actor: string) {
  return sql`SELECT c.revision, p.record_key AS id, p.document->>'handle' AS handle,
    p.document->'draft'->>'name' AS name FROM mcp_connections c JOIN mcp_records p
    ON p.collection='profiles' AND p.record_key=CASE WHEN c.sender=${actor} THEN c.recipient ELSE c.sender END
    WHERE c.status='connected' AND (c.sender=${actor} OR c.recipient=${actor})`;
}

async function profile(tx: Client, actor: string) {
  const [row] =
    await tx`SELECT 1 FROM mcp_records WHERE collection='profiles' AND record_key=${actor}`;
  return !!row;
}

async function rooms(sql: Client, actor: string) {
  const choices = await sql<
    RoomChoice[]
  >`SELECT r.id,r.name FROM mcp_break_room_members m
    JOIN mcp_break_rooms r ON r.id=m.room_id WHERE m.account_id=${actor} ORDER BY lower(r.name),r.id`;
  return [...choices];
}

export const getRoomChoices = cache(async (): Promise<RoomChoice[]> => {
  const viewer = await getCurrentAccount();
  return viewer ? rooms(await database(), viewer.id) : [];
});

export async function getRoomLobby(): Promise<RoomLobby> {
  const viewer = await getCurrentAccount();
  if (!viewer) return { viewer: "guest", rooms: [], invitations: [] };
  const sql = await database();
  const actor = viewer.id;
  return await sql.begin(
    "isolation level repeatable read read only",
    async (tx) => {
      if (!(await profile(tx, actor)))
        return { viewer: "unpublished" as const, rooms: [], invitations: [] };
      const invitations = await tx<RoomLobby["invitations"]>`SELECT i.id,
      jsonb_build_object('id',r.id,'name',r.name) AS room,
      jsonb_build_object('handle',c.handle,'name',c.name) AS inviter
      FROM mcp_break_room_invites i JOIN mcp_break_rooms r ON r.id=i.room_id
      JOIN (${contacts(tx, actor)}) c ON c.id=i.inviter_id AND c.revision=i.edge_revision
      WHERE i.invited_id=${actor} ORDER BY i.created_at DESC,i.id`;
      return {
        viewer: "member" as const,
        rooms: await rooms(tx, actor),
        invitations,
      };
    },
  );
}

type Membership = { id: string; name: string; owner: boolean };
async function membership(sql: Client, actor: string, id: string) {
  const [row] = await sql<Membership[]>`SELECT r.id,r.name, m.ordinal=(
      SELECT min(ordinal) FROM mcp_break_room_members first WHERE first.room_id=r.id
    ) AS owner FROM mcp_break_rooms r JOIN mcp_break_room_members m ON m.room_id=r.id AND m.account_id=${actor}
    WHERE r.id=${id}`;
  return row;
}

async function requireOwner(tx: TransactionSql, actor: string, id: string) {
  if (!(await membership(tx, actor, requireRoomId(id)))?.owner)
    throw new BreakRoomError("Only the room owner can do that.");
}

export async function getRoomDetail(
  id: string,
  before?: string,
): Promise<RoomDetail | null> {
  if (!isRoomId(id) || (before !== undefined && !isRoomId(before))) return null;
  const viewer = await getCurrentAccount();
  if (!viewer) return null;
  const actor = viewer.id,
    sql = await database();
  return await sql.begin(
    "isolation level repeatable read read only",
    async (tx) => {
      const room = await membership(tx, actor, id);
      if (!room) return null;
      const members = await tx<
        RoomPerson[]
      >`SELECT p.document->>'handle' AS handle,p.document->'draft'->>'name' AS name
      FROM mcp_break_room_members m JOIN mcp_records p ON p.collection='profiles' AND p.record_key=m.account_id
      WHERE m.room_id=${id} ORDER BY m.ordinal`;
      const pending = room.owner
        ? await tx<RoomDetail["pending"]>`SELECT i.id,
      jsonb_build_object('handle',c.handle,'name',c.name) AS person FROM mcp_break_room_invites i
      JOIN (${contacts(tx, actor)}) c ON c.id=i.invited_id AND c.revision=i.edge_revision
      WHERE i.room_id=${id} AND i.inviter_id=${actor} ORDER BY c.name,c.handle`
        : [];
      const invitees = room.owner
        ? await tx<
            RoomPerson[]
          >`SELECT c.name,c.handle FROM (${contacts(tx, actor)}) c
      WHERE NOT EXISTS(SELECT 1 FROM mcp_break_room_members m WHERE m.room_id=${id} AND m.account_id=c.id)
      AND NOT EXISTS(SELECT 1 FROM mcp_break_room_invites i WHERE i.room_id=${id} AND i.invited_id=c.id AND i.edge_revision=c.revision)
      ORDER BY c.name,c.handle`
        : [];
      return {
        ...room,
        members,
        pending,
        invitees,
        ...(await selectRoomPosts(tx, actor, id, before)),
      };
    },
  );
}

export async function createRoom(
  actor: string,
  value: string,
  clientId: string,
): Promise<string> {
  const id = requireRoomId(clientId),
    name = roomName(value);
  return withWriteTransaction(async (tx) => {
    if (!(await profile(tx, actor)))
      throw new BreakRoomError("Publish your profile to create a room.");
    const inserted =
      await tx`INSERT INTO mcp_break_rooms(id,name) VALUES(${id},${name}) ON CONFLICT DO NOTHING RETURNING id`;
    if (!inserted.length) {
      const existing = await membership(tx, actor, id);
      if (existing?.owner && existing.name === name) return id;
      throw new BreakRoomError(
        "This request was already used. Start a new room.",
      );
    }
    await tx`INSERT INTO mcp_break_room_members(room_id,account_id) VALUES(${id},${actor})`;
    return id;
  });
}

export async function inviteToRoom(
  actor: string,
  roomId: string,
  handle: string,
) {
  return withWriteTransaction(async (tx) => {
    await requireOwner(tx, actor, roomId);
    const [c] = await tx<
      { id: string; revision: string }[]
    >`SELECT c.id,c.revision FROM (${contacts(tx, actor)}) c
      WHERE c.handle=${handle} AND NOT EXISTS(SELECT 1 FROM mcp_break_room_members m WHERE m.room_id=${roomId} AND m.account_id=c.id)`;
    if (!c)
      throw new BreakRoomError(
        "Choose a current connection who is not already in the room.",
      );
    await tx`INSERT INTO mcp_break_room_invites(id,room_id,inviter_id,invited_id,edge_revision)
      VALUES(${randomUUID()},${roomId},${actor},${c.id},${c.revision})
      ON CONFLICT(room_id,invited_id) DO UPDATE SET id=EXCLUDED.id,inviter_id=EXCLUDED.inviter_id,
        edge_revision=EXCLUDED.edge_revision,created_at=now()
        WHERE mcp_break_room_invites.edge_revision<>EXCLUDED.edge_revision`;
  });
}

export async function respondRoomInvite(
  actor: string,
  inviteId: string,
  accept: boolean,
): Promise<string> {
  const id = requireRoomId(inviteId);
  return withWriteTransaction(async (tx) => {
    const [row] = await tx<
      { room_id: string }[]
    >`DELETE FROM mcp_break_room_invites i
      USING (${contacts(tx, actor)}) c WHERE i.id=${id} AND i.invited_id=${actor}
      AND c.id=i.inviter_id AND c.revision=i.edge_revision RETURNING i.room_id`;
    if (!row)
      throw new BreakRoomError("This invitation is no longer available.");
    if (accept)
      await tx`INSERT INTO mcp_break_room_members(room_id,account_id) VALUES(${row.room_id},${actor}) ON CONFLICT DO NOTHING`;
    return row.room_id;
  });
}

export async function cancelRoomInvite(actor: string, inviteId: string) {
  const id = requireRoomId(inviteId);
  return withWriteTransaction(async (tx) => {
    // Invitations belong to the issuing owner; their departure cascades all outstanding invites.
    const removed =
      await tx`DELETE FROM mcp_break_room_invites WHERE id=${id} AND inviter_id=${actor} RETURNING id`;
    if (!removed.length)
      throw new BreakRoomError("This invitation is no longer available.");
  });
}

export async function removeRoomMember(
  actor: string,
  roomId: string,
  handle: string,
) {
  return withWriteTransaction(async (tx) => {
    await requireOwner(tx, actor, roomId);
    const removed =
      await tx`DELETE FROM mcp_break_room_members m USING mcp_records p
      WHERE m.room_id=${roomId} AND p.collection='profiles' AND p.record_key=m.account_id
      AND p.document->>'handle'=${handle} AND m.account_id<>${actor} RETURNING m.account_id`;
    if (!removed.length)
      throw new BreakRoomError("Choose another current room member.");
  });
}

export async function leaveRoom(actor: string, roomId: string) {
  const id = requireRoomId(roomId);
  return withWriteTransaction(async (tx) => {
    const removed =
      await tx`DELETE FROM mcp_break_room_members WHERE room_id=${id} AND account_id=${actor} RETURNING room_id`;
    if (!removed.length) throw new BreakRoomError("This room is unavailable.");
  });
}
