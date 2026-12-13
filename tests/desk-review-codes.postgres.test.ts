import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { registerHooks } from "node:module";
import test from "node:test";
import postgres from "postgres";

// MCP_DESK_TEST_POSTGRES points to a local role allowed to create a disposable database.
const localAdmin = process.env.MCP_DESK_TEST_POSTGRES;
test("two desk visitors redeem independently; retries cannot publish twice or change a review", {
  skip: !localAdmin && "set MCP_DESK_TEST_POSTGRES to a loopback PostgreSQL instance",
}, async t => {
  const url = new URL(localAdmin!);
  assert.ok(["postgres:", "postgresql:"].includes(url.protocol) && ["127.0.0.1", "[::1]"].includes(url.hostname));
  assert.equal(url.search, "");
  const name = "mcp_desk_test_" + randomUUID().replaceAll("-", "");
  const admin = postgres(url.href, {max:1, onnotice() {}});
  const previous = process.env.DATABASE_URL;
  let created = false;
  let db: postgres.Sql | undefined;
  const hook = registerHooks({resolve(specifier, context, next) {
    return next(specifier === "server-only" ? "next/dist/compiled/server-only/empty.js" : specifier, context);
  }});
  t.after(async () => {
    try {
      await db?.end({timeout:2});
      if (created) await admin`DROP DATABASE ${admin(name)}`;
    } finally {
      await admin.end({timeout:2});
      hook.deregister();
      if (previous === undefined) delete process.env.DATABASE_URL;
      else process.env.DATABASE_URL = previous;
    }
  });
  await admin`CREATE DATABASE ${admin(name)}`;
  created = true;
  url.pathname = "/" + name;
  process.env.DATABASE_URL = url.href;
  const {database} = await import("../src/lib/database");
  db = await database();
  const {manageDeskReviewCode, useDeskReviewCode} = await import("../src/lib/desk-reviews");
  const owner = randomUUID(), other = randomUUID(), batch = randomUUID();
  const desk = randomBytes(18).toString("base64url"), otherDesk = randomBytes(18).toString("base64url");
  await db`INSERT INTO mcp_desk_batches(id,label,kit_count) VALUES(${batch},'Disposable test',2)`;
  for (const [position, id, handle, code] of [[1, owner, "service-owner", desk], [2, other, "manager", otherDesk]] as const) {
    const profile = JSON.stringify({handle, accountId:id, draft:{name:handle}});
    await db`INSERT INTO mcp_records VALUES ('accounts',${id},${JSON.stringify({id,handle})}::text::jsonb),
      ('profiles',${id},${profile}::text::jsonb)`;
    await db`INSERT INTO mcp_desk_tents(public_code,batch_id,position,status,owner_id,claimed_at,expires_at)
      VALUES(${code},${batch},${position},'claimed',${id},now(),now()+interval '1 day')`;
  }
  const draft = {name:"Visitor A",rating:2,text:"My first-hand experience at the desk.",consent:"yes"};
  const secondDraft = {...draft, name:"Visitor B", rating:5};
  await assert.rejects(manageDeskReviewCode(other, desk, false));
  const first = await manageDeskReviewCode(owner, desk, false);
  const second = await manageDeskReviewCode(owner, desk, false);
  assert.ok(first && second && first !== second);
  await assert.rejects(useDeskReviewCode(otherDesk, randomUUID(), "test", first, draft));
  const nonce = randomUUID();
  const [path, retry] = await Promise.all([1, 2].map(() => useDeskReviewCode(desk, nonce, "test", first, draft)));
  assert.equal(path, retry);
  await assert.rejects(useDeskReviewCode(desk, nonce, "test", first, {...draft, name:"A different author"}));
  await assert.rejects(useDeskReviewCode(desk, nonce, "test", first, {...draft, text:"Changed review text."}));
  await assert.rejects(useDeskReviewCode(desk, randomUUID(), "test", first, draft));
  const secondPath = await useDeskReviewCode(desk, randomUUID(), "test", second, secondDraft);
  assert.notEqual(path, secondPath);
  const records = await db`SELECT document FROM mcp_records WHERE collection='reviews'`;
  assert.equal(records.length,2);
  assert.ok(records.every(r => r.document.deskMethod==="code" && r.document.accountId===owner && r.document.invitationId==="desk:"+r.document.id));
  const pending = await manageDeskReviewCode(owner, desk, false);
  await manageDeskReviewCode(owner, desk, true);
  await assert.rejects(useDeskReviewCode(desk, randomUUID(), "test", pending, draft));
  await db`UPDATE mcp_desk_tents SET status='void',retired_at=now() WHERE public_code=${desk}`;
  await assert.rejects(useDeskReviewCode(desk, nonce, "test", first, draft));
  await assert.rejects(manageDeskReviewCode(owner, desk, false));
});
