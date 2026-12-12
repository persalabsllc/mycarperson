import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { registerHooks } from "node:module";
import test from "node:test";
import postgres from "postgres";

const adminUrl = process.env.MCP_INVITE_TEST_POSTGRES;
test("personal invitations survive onboarding, grant one explicit connection and can be revoked", { skip: !adminUrl && "set MCP_INVITE_TEST_POSTGRES" }, async t => {
  const url = new URL(adminUrl!);
  assert.ok(["postgres:", "postgresql:"].includes(url.protocol) && ["127.0.0.1", "[::1]"].includes(url.hostname) && !url.search);
  const name = "mcp_invite_test_" + randomUUID().replaceAll("-", "");
  const admin = postgres(url.href, { max:1, onnotice() {} });
  const previous = process.env.DATABASE_URL;
  const hooks = registerHooks({resolve(specifier,context,next) {
    return next(specifier === "server-only" ? "next/dist/compiled/server-only/empty.js" : specifier,context);
  }});
  let db: postgres.Sql | undefined;
  let created = false;
  t.after(async () => {
    try { await db?.end({timeout:2}); if (created) await admin`DROP DATABASE ${admin(name)}`; }
    finally { await admin.end(); hooks.deregister(); if (previous === undefined) delete process.env.DATABASE_URL; else process.env.DATABASE_URL = previous; }
  });
  await admin`CREATE DATABASE ${admin(name)}`; created = true;
  url.pathname = "/" + name;
  process.env.DATABASE_URL = url.href;
  const { database } = await import("../src/lib/database");
  const { createNetworkInvite, rememberNetworkInvite, resolveNetworkInvite, networkInviteView, revokeNetworkInvite } = await import("../src/lib/network-invites");
  const { ensureNetworkInviteSchema } = await import("../src/lib/network-invite-schema");
  const sql = db = await database();
  await sql.begin(ensureNetworkInviteSchema);
  const [owner, colleague, other] = Array.from({length:3}, () => randomUUID());
  const profile = (id: string) => sql`INSERT INTO mcp_records VALUES ('profiles',${id},
    ${JSON.stringify({accountId:id, handle:id, draft:{name:"Member " + id, role:"Sales manager", dealership:"Triangle Ford"}})}::text::jsonb)`;
  for (const id of [owner,colleague,other]) await sql`INSERT INTO mcp_records VALUES('accounts',${id},${JSON.stringify({id,handle:id})}::text::jsonb)`;
  await profile(owner); await profile(other);
  await assert.rejects(createNetworkInvite(colleague,"Sam"));
  const invite = await createNetworkInvite(owner,"  Morgan  ");
  assert.equal(invite.inviterName, "Member " + owner);
  assert.equal((await networkInviteView(null,invite.token))?.viewer,"guest");
  assert.equal((await networkInviteView(owner,invite.token))?.viewer,"self");
  assert.equal((await networkInviteView(colleague,invite.token))?.viewer,"unpublished");
  await assert.rejects(resolveNetworkInvite(owner,invite.token,"accept",""));
  await assert.rejects(resolveNetworkInvite(colleague,invite.token,"accept",""));
  await rememberNetworkInvite(colleague,invite.token);
  assert.equal((await networkInviteView(colleague,"pending"))?.handle,owner);
  assert.equal(await networkInviteView(other,"pending"),null);
  await profile(colleague);
  assert.equal((await networkInviteView(colleague,"pending"))?.viewer,"member");
  assert.equal((await sql`SELECT 1 FROM mcp_connections`).length,0);
  await Promise.all([0,1].map(() => resolveNetworkInvite(colleague,"pending","accept","")));
  assert.equal((await sql`SELECT 1 FROM mcp_connections WHERE status='connected'`).length,1);
  await assert.rejects(resolveNetworkInvite(other,invite.token,"accept",""));
  assert.equal(await networkInviteView(null,invite.token),null);
  assert.equal((await networkInviteView(colleague,invite.token))?.viewer,"accepted");
  const extra = await createNetworkInvite(owner,"Different colleague");
  await Promise.all([0,1].map(() => resolveNetworkInvite(other,extra.token,"decline","")));
  assert.equal((await sql`SELECT 1 FROM mcp_connections`).length,1);
  assert.equal((await networkInviteView(other,extra.token))?.viewer,"declined");
  const revoke = await createNetworkInvite(owner,"");
  await assert.rejects(revokeNetworkInvite(other,revoke.id)); await revokeNetworkInvite(owner,revoke.id);
  assert.equal(await networkInviteView(other,revoke.token),null);
  const expired = await createNetworkInvite(owner,"");
  await sql`UPDATE mcp_network_invites SET expires_at=now()-interval '1 day' WHERE id=${expired.id}`;
  await assert.rejects(resolveNetworkInvite(other,expired.token,"accept",""));
  assert.equal(await networkInviteView(null,expired.token),null);
  const stale = await createNetworkInvite(owner,"");
  const [edge] = await sql`SELECT revision FROM mcp_connections`;
  await assert.rejects(resolveNetworkInvite(colleague,stale.token,"accept",""));
  await resolveNetworkInvite(colleague,stale.token,"accept",edge.revision);
  assert.equal((await sql`SELECT revision FROM mcp_connections`)[0].revision,edge.revision);
  const race = await createNetworkInvite(owner,"");
  const results = await Promise.allSettled([resolveNetworkInvite(colleague,race.token,"accept",edge.revision),resolveNetworkInvite(other,race.token,"accept","")]);
  assert.equal(results.filter(r => r.status === "fulfilled").length,1);
  await sql`DELETE FROM mcp_records WHERE collection='accounts' AND record_key=${owner}`;
  assert.equal((await sql`SELECT 1 FROM mcp_network_invites`).length,0);
  assert.equal((await sql`SELECT 1 FROM mcp_network_invite_intents`).length,0);
});
