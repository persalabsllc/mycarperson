import "server-only";
import { randomBytes, randomUUID } from "node:crypto";
import { z } from "zod";
import type { Sql, TransactionSql } from "postgres";
import { digest } from "./account-credentials";
import { pairKey } from "./connection-workflow";
import { database } from "./database";
import { getCurrentAccount } from "./auth";
import { withWriteTransaction } from "./store";
import { networkInviteToken, type InviteView, type ManagedInvite } from "./network-invite-types";

export class NetworkInviteError extends Error {}
const unavailable = "This invitation is no longer available. Ask your colleague for a new link.";
type InviteRow = {
  id: string; owner_id: string; recipient_id: string | null; state: "open" | "accepted" | "declined" | "revoked";
  expired: boolean; name: string; handle: string; role: string; dealership: string; published: boolean; edge_revision: string | null;
};

export async function createNetworkInvite(actor: string, label: unknown) {
  if (typeof label !== "string" || label.trim().length > 64 || /[\u0000-\u001f\u007f]/.test(label)) {
    throw new NetworkInviteError("Use up to 64 characters for your colleague’s name.");
  }
  const token = randomBytes(32).toString("base64url");
  const id = randomUUID();
  return withWriteTransaction(async tx => {
    const [published] = await tx<{name:string}[]>`SELECT document->'draft'->>'name' AS name FROM mcp_records WHERE collection='profiles' AND record_key=${actor}`;
    if (!published) throw new NetworkInviteError("Publish your profile before inviting a colleague.");
    const [rate] = await tx`SELECT count(*)::int AS n FROM mcp_network_invites
      WHERE owner_id=${actor} AND created_at>now()-interval '1 day'`;
    if (rate.n >= 20) throw new NetworkInviteError("You’ve created 20 invitations in the last day. Try again tomorrow.");
    await tx`INSERT INTO mcp_network_invites(id,token_hash,owner_id,label) VALUES
      (${id},${digest(token)},${actor},${label.trim()})`;
    return { id, token, inviterName:published.name };
  });
}

export async function myNetworkInvites(): Promise<ManagedInvite[]> {
  const actor = await getCurrentAccount();
  if (!actor) return [];
  const sql = await database();
  const rows = await sql<{id:string; label:string; expires_at:Date; created_at:Date}[]>`
    SELECT id,label,expires_at,created_at FROM mcp_network_invites
    WHERE owner_id=${actor.id} AND state='open' AND expires_at>now() ORDER BY created_at DESC,id`;
  return rows.map(row => ({ id:row.id, label:row.label, createdAt:row.created_at.toISOString(), expiresAt:row.expires_at.toISOString() }));
}

export async function revokeNetworkInvite(actor: string, id: unknown) {
  if (!z.uuid().safeParse(id).success) throw new NetworkInviteError(unavailable);
  await withWriteTransaction(async tx => {
    const [row] = await tx`UPDATE mcp_network_invites SET state='revoked'
      WHERE id=${String(id)} AND owner_id=${actor} AND state IN ('open','revoked') RETURNING id`;
    if (!row) throw new NetworkInviteError(unavailable);
  });
}

async function lookup(sql: Sql | TransactionSql, actor: string | null, ref: string) {
  if (ref !== "pending" && !networkInviteToken.test(ref)) return null;
  if (ref === "pending" && !actor) return null;
  const target = ref === "pending" ? sql`i.id=(SELECT invite_id FROM mcp_network_invite_intents WHERE member_id=${actor})`
    : sql`i.token_hash=${digest(ref)}`;
  const [row] = await sql<InviteRow[]>`
    SELECT i.id,i.owner_id,i.recipient_id,i.state,i.expires_at<=now() AS expired,
      p.document->>'handle' AS handle,p.document->'draft'->>'name' AS name,
      p.document->'draft'->>'role' AS role,p.document->'draft'->>'dealership' AS dealership,
      EXISTS (SELECT 1 FROM mcp_records WHERE collection='profiles' AND record_key=${actor}) AS published,
      c.revision AS edge_revision
    FROM mcp_network_invites i JOIN mcp_records p ON p.collection='profiles' AND p.record_key=i.owner_id
    LEFT JOIN mcp_connections c ON c.pair_key=least(i.owner_id COLLATE "C",${actor}::text COLLATE "C")||':'||
      greatest(i.owner_id COLLATE "C",${actor}::text COLLATE "C")
    WHERE ${target}`;
  return row ?? null;
}

export async function networkInviteView(actor: string | null, ref: string): Promise<InviteView | null> {
  if (ref !== "pending" && !networkInviteToken.test(ref)) return null;
  const row = await lookup(await database(), actor, ref);
  if (!row) return null;
  let viewer: InviteView["viewer"];
  if ((row.state === "accepted" || row.state === "declined") && actor && actor === row.recipient_id) viewer = row.state;
  else if (row.expired || row.state !== "open") return null;
  else if (!actor) viewer = "guest";
  else if (actor === row.owner_id) viewer = "self";
  else viewer = row.published ? "member" : "unpublished";
  return { viewer, name:row.name, handle:row.handle, role:row.role, dealership:row.dealership, edgeRevision:row.edge_revision ?? "" };
}

export async function rememberNetworkInvite(actor: string, ref: string) {
  await withWriteTransaction(async tx => {
    const row = await lookup(tx,actor,ref);
    if (!row || row.expired || row.state !== "open" || row.owner_id === actor) throw new NetworkInviteError(unavailable);
    await tx`INSERT INTO mcp_network_invite_intents(member_id,invite_id) VALUES (${actor},${row.id})
      ON CONFLICT(member_id) DO UPDATE SET invite_id=excluded.invite_id`;
  });
}

export async function resolveNetworkInvite(actor: string, ref: string, decision: "accept" | "decline", expectedRevision: string) {
  if (decision !== "accept" && decision !== "decline") throw new NetworkInviteError(unavailable);
  await withWriteTransaction(async tx => {
    const row = await lookup(tx,actor,ref);
    const next = decision === "accept" ? "accepted" : "declined";
    if (!row || row.owner_id === actor) throw new NetworkInviteError(unavailable);
    if (row.state === next && row.recipient_id === actor) return;
    if (row.state !== "open" || row.expired || !row.published) throw new NetworkInviteError(unavailable);
    if (expectedRevision !== (row.edge_revision ?? "")) throw new NetworkInviteError("Your connection changed. Refresh this invitation before responding.");
    const key = pairKey(actor,row.owner_id);
    if (decision === "accept") {
      // Creating the invitation and accepting it are the two explicit consents. Keep
      // an existing connected pair's revision so its conversations and introductions survive.
      await tx`INSERT INTO mcp_connections(pair_key,sender,recipient,status,revision,changed_at)
        VALUES (${key},${row.owner_id},${actor},'connected',${randomUUID()},now())
        ON CONFLICT(pair_key) DO UPDATE SET status='connected',revision=excluded.revision,changed_at=excluded.changed_at
        WHERE mcp_connections.status<>'connected'`;
    } else {
      await tx`UPDATE mcp_connections SET status='declined',revision=${randomUUID()},changed_at=now()
        WHERE pair_key=${key} AND sender=${row.owner_id} AND recipient=${actor} AND status='pending'`;
    }
    await tx`UPDATE mcp_network_invites SET state=${next},recipient_id=${actor} WHERE id=${row.id}`;
  });
}
