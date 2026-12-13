import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { createRequire, registerHooks } from "node:module";
import test from "node:test";
import postgres from "postgres";
import {
  deskTentCodeValid,
  normalizeDeskAddress,
} from "../src/lib/desk-tent-types";

const mailing = {
  recipient: "Morgan Lee",
  dealership: "",
  line1: "14 Test Way",
  line2: "",
  city: "San Juan",
  state: "pr",
  zip: "00901-0012",
};
test("desk tent addresses and case-sensitive scan identifiers", () => {
  assert.equal(normalizeDeskAddress(mailing).state, "PR");
  for (const state of ["DC", "GU", "VI", "AE"])
    assert.equal(normalizeDeskAddress({ ...mailing, state }).state, state);
  assert.throws(() => normalizeDeskAddress({ ...mailing, zip: "bad" }));
  assert.throws(() => normalizeDeskAddress({ ...mailing, line1: "x\nx" }));
  assert.throws(() => normalizeDeskAddress({ ...mailing, state: "XX" }));
  assert.throws(() => normalizeDeskAddress({ ...mailing, recipient: "  " }));
  assert.ok(deskTentCodeValid("a1_-".repeat(6)));
  assert.equal(deskTentCodeValid("a".repeat(25)), false);
  assert.equal(deskTentCodeValid("a".repeat(23) + "/"), false);
});

const adminUrl =
  process.env.MCP_DESK_TENT_TEST_POSTGRES ??
  process.env.MCP_COMMENT_TEST_POSTGRES;
test(
  "desk tent issuance, fulfillment, address privacy, claims and retirement in PostgreSQL",
  {
    skip:
      !adminUrl &&
      "set MCP_DESK_TENT_TEST_POSTGRES to a loopback PostgreSQL admin database",
  },
  async (t) => {
    const url = new URL(adminUrl!);
    assert.ok(
      ["postgres:", "postgresql:"].includes(url.protocol) &&
        ["127.0.0.1", "[::1]"].includes(url.hostname) &&
        !url.search,
    );
    const dbName = "mcp_desks_test_" + randomUUID().replaceAll("-", "");
    const admin = postgres(url.href, { max: 1, onnotice() {} });
    const previous = process.env.DATABASE_URL;
    const hook = registerHooks({
      resolve(s, c, n) {
        return n(
          s === "server-only" ? "next/dist/compiled/server-only/empty.js" : s,
          c,
        );
      },
    });
    let created = false,
      connection: postgres.Sql | undefined;
    t.after(async () => {
      try {
        await connection?.end({ timeout: 2 });
        if (created) await admin`DROP DATABASE ${admin(dbName)}`;
      } finally {
        await admin.end({ timeout: 2 });
        hook.deregister();
        if (previous === undefined) delete process.env.DATABASE_URL;
        else process.env.DATABASE_URL = previous;
      }
    });
    await admin`CREATE DATABASE ${admin(dbName)}`;
    created = true;
    url.pathname = "/" + dbName;
    process.env.DATABASE_URL = url.href;
    let token = "";
    t.mock.method(
      createRequire(import.meta.url)("next/headers"),
      "cookies",
      async () => ({ get: () => (token ? { value: token } : undefined) }),
    );
    const { database } = await import("../src/lib/database");
    const { newSession } = await import("../src/lib/auth");
    const api = await import("../src/lib/desk-tents");
    const db = (connection = await database());
    async function member(handle: string, published = true) {
      const id = randomUUID(),
        session = newSession(id);
      await db`INSERT INTO mcp_records VALUES ('accounts',${id},${db.json({ id, handle })}),('sessions',${session.row.tokenHash},${db.json(session.row)})`;
      if (published)
        await db`INSERT INTO mcp_records VALUES ('profiles',${id},${db.json({ handle, draft: { name: "Test " + handle }, accountId: id })})`;
      return { id, token: session.token, handle };
    }
    const mod = await member("kyle"),
      owner = await member("owner"),
      other = await member("other"),
      newcomer = await member("new", false);
    const batch = randomUUID();
    assert.deepEqual(await api.getMyDeskTents(), {
      viewer: "guest",
      requests: [],
      tents: [],
    });
    assert.equal(await api.getDeskAdmin(), null);
    assert.equal(await api.getPrintableDeskBatch(batch, 1, 2, true), null);
    token = other.token;
    await assert.rejects(api.createDeskBatch(batch, 12));
    token = mod.token;
    await assert.rejects(api.createDeskBatch(batch, 1001));
    const [b1, b2] = await Promise.all([
      api.createDeskBatch(batch, 12, "Pilot"),
      api.createDeskBatch(batch, 12, "Pilot"),
    ]);
    assert.equal(b1, b2);
    await assert.rejects(api.createDeskBatch(batch, 11, "Pilot"));
    const publicPrint = await api.getPrintableDeskBatch(batch);
    assert.ok(publicPrint);
    assert.equal(publicPrint.tents.length, 12);
    assert.ok(publicPrint.tents.every((t) => t.claimCode === null));
    const printed = await api.getPrintableDeskBatch(batch, 1, 12, true);
    assert.ok(printed);
    const cards = printed.tents;
    assert.equal(new Set(cards.map((t) => t.code)).size, 12);
    assert.equal(new Set(cards.map((t) => t.claimCode)).size, 12);
    const reprints = await api.getPrintableDeskBatch(batch, 4, 2, true);
    assert.deepEqual(reprints!.tents, cards.slice(3, 5));
    assert.deepEqual(
      cards.map((t) => t.position),
      Array.from({ length: 12 }, (_, i) => i + 1),
    );
    await assert.rejects(api.getPrintableDeskBatch(batch, 1, 41, true));
    const [row] =
      await db`SELECT claim_hash FROM mcp_desk_tents WHERE public_code=${cards[0].code}`;
    assert.equal(
      row.claim_hash,
      createHash("sha256")
        .update(cards[0].claimCode!.replaceAll("-", ""))
        .digest("hex"),
    );

    const requested = randomUUID();
    const [req, retry] = await Promise.all([
      api.requestDeskTent(owner.id, requested, mailing),
      api.requestDeskTent(owner.id, requested, mailing),
    ]);
    assert.equal(req, retry);
    await assert.rejects(
      api.requestDeskTent(owner.id, requested, {
        ...mailing,
        line1: "different",
      }),
    );
    await assert.rejects(api.requestDeskTent(owner.id, randomUUID(), mailing));
    const second = await api.requestDeskTent(other.id, randomUUID(), mailing);
    const adminView = await api.getDeskAdmin();
    assert.equal(
      adminView!.requests.find((r) => r.id === req)!.address?.state,
      "PR",
    );
    await Promise.all([
      api.assignDeskTent(req, cards[0].code),
      api.assignDeskTent(req, cards[0].code),
    ]);
    await assert.rejects(api.assignDeskTent(second, cards[0].code));
    assert.deepEqual(await api.resolveDeskTent(cards[0].code), {
      state: "unclaimed",
    });
    token = other.token;
    assert.ok(!(await api.getMyDeskTents()).requests.some((r) => r.id === req));
    assert.equal(await api.getPrintableDeskBatch(batch, 1, 2, true), null);
    await assert.rejects(api.shipDeskTent(cards[0].code));
    await assert.rejects(
      api.claimDeskTent(other.id, cards[0].code, cards[0].claimCode!),
    );
    await assert.rejects(api.cancelDeskRequest(other.id, req));
    await assert.rejects(api.deactivateDeskTent(other.id, cards[0].code));
    await assert.rejects(
      api.claimDeskTent(owner.id, cards[0].code, cards[1].claimCode!),
    );
    token = mod.token;
    await Promise.all([
      api.shipDeskTent(cards[0].code),
      api.shipDeskTent(cards[0].code),
    ]);
    await assert.rejects(api.cancelDeskRequest(owner.id, req));
    token = owner.token;
    const shipped = (await api.getMyDeskTents()).requests[0];
    assert.ok(shipped.shippedAt);
    assert.equal(shipped.address, null);
    assert.equal(shipped.status, "shipped");
    assert.equal(shipped.publicCode, cards[0].code);
    const looseProof = cards[0].claimCode!.toLowerCase().replaceAll("-", " ");
    await Promise.all([
      api.claimDeskTent(owner.id, cards[0].code, looseProof),
      api.claimDeskTent(owner.id, cards[0].code, looseProof),
    ]);
    assert.deepEqual(await api.activeDeskTentTarget(db, cards[0].code), {
      accountId: owner.id,
      name: "Test owner",
      handle: "owner",
    });
    await db`UPDATE mcp_desk_tents SET expires_at=now()-interval '2 days' WHERE public_code=${cards[0].code}`;
    assert.deepEqual(await api.resolveDeskTent(cards[0].code), {
      state: "active",
      handle: "owner",
    });
    await assert.rejects(api.requestDeskTent(owner.id, randomUUID(), mailing));
    token = mod.token;
    for (const visibility of ["visible", "hidden"]) {
      const id = randomUUID();
      await db`INSERT INTO mcp_desk_review_requests(id,client_id,tent_code,owner_id,method,expires_at,confirmed_at)
      VALUES (${id},${randomUUID()},${cards[0].code},${owner.id},'code',now(),now())`;
      await db`INSERT INTO mcp_records VALUES('reviews',${id},${db.json({
        id,
        accountId: owner.id,
        invitationId: "desk:" + id,
        source: "desk",
        moderation: { status: visibility },
      })})`;
    }
    const counted = await api.getDeskAdmin();
    assert.deepEqual(counted!.metrics, { activated: 1, reviewed: 1 });
    assert.equal(
      counted!.tents.find((t) => t.code === cards[0].code)!.reviewCount,
      1,
    );
    assert.equal(
      counted!.tents.find((t) => t.code === cards[1].code)!.reviewCount,
      0,
    );
    assert.equal(
      (await api.getPrintableDeskBatch(batch, 1, 1, true))!.tents[0].claimCode,
      null,
    );
    await api.deactivateDeskTent(owner.id, cards[0].code);
    assert.deepEqual(await api.resolveDeskTent(cards[0].code), {
      state: "inactive",
    });
    assert.equal(await api.activeDeskTentTarget(db, cards[0].code), null);
    await assert.rejects(
      api.claimDeskTent(owner.id, cards[0].code, looseProof),
    );
    const replacement = await api.requestDeskTent(
      owner.id,
      randomUUID(),
      mailing,
    );
    await api.assignDeskTent(replacement, cards[1].code);
    await api.cancelDeskRequest(owner.id, replacement);
    await api.cancelDeskRequest(owner.id, replacement);
    assert.deepEqual(await api.resolveDeskTent(cards[1].code), {
      state: "inactive",
    });
    assert.equal(
      (
        await db`SELECT address FROM mcp_desk_requests WHERE id=${replacement}`
      )[0].address,
      null,
    );

    // A direct-mail card has no preset identity. Just one simultaneous claimant can own it.
    await api.shipDeskTent(cards[2].code);
    await assert.rejects(
      api.claimDeskTent(newcomer.id, cards[2].code, cards[2].claimCode!),
      /Publish/,
    );
    const results = await Promise.allSettled([
      api.claimDeskTent(owner.id, cards[2].code, cards[2].claimCode!),
      api.claimDeskTent(other.id, cards[2].code, cards[2].claimCode!),
    ]);
    assert.equal(results.filter((s) => s.status === "fulfilled").length, 1);
    const winner = results[0].status === "fulfilled" ? owner : other;
    assert.equal(
      (await api.resolveDeskTent(cards[2].code)).handle,
      winner.handle,
    );
    await db`DELETE FROM mcp_records WHERE collection='profiles' AND record_key=${winner.id}`;
    assert.deepEqual(await api.resolveDeskTent(cards[2].code), {
      state: "unpublished",
    });
    assert.equal(await api.activeDeskTentTarget(db, cards[2].code), null);
    await db`DELETE FROM mcp_records WHERE collection='accounts' AND record_key=${winner.id}`;
    assert.deepEqual(await api.resolveDeskTent(cards[2].code), {
      state: "inactive",
    });
    await assert.rejects(
      api.claimDeskTent(mod.id, cards[2].code, cards[2].claimCode!),
    );

    const prospective = await api.requestDeskTent(
      newcomer.id,
      randomUUID(),
      mailing,
    );
    await api.assignDeskTent(prospective, cards[3].code);
    await db`UPDATE mcp_desk_tents SET expires_at=now()-interval '1 second' WHERE public_code=${cards[3].code}`;
    await assert.rejects(api.shipDeskTent(cards[3].code));
    assert.equal(
      (await api.getPrintableDeskBatch(batch, 4, 1, true))!.tents[0].claimCode,
      null,
    );
    await assert.rejects(
      api.claimDeskTent(mod.id, cards[3].code, cards[3].claimCode!),
    );
    const afterExpiry = await api.requestDeskTent(
      newcomer.id,
      randomUUID(),
      mailing,
    );
    assert.notEqual(afterExpiry, prospective);
    assert.equal(
      (
        await db`SELECT address FROM mcp_desk_requests WHERE id=${prospective}`
      )[0].address,
      null,
    );
    await db`DELETE FROM mcp_records WHERE collection='accounts' AND record_key=${newcomer.id}`;
    assert.equal(
      (
        await db`SELECT id FROM mcp_desk_requests WHERE member_id=${newcomer.id}`
      ).length,
      0,
    );
    assert.deepEqual(await api.resolveDeskTent(cards[3].code), {
      state: "inactive",
    });

    const stock = await api.createDeskBatch(randomUUID(), 1000, "Volume run");
    assert.equal(
      (await api.getPrintableDeskBatch(stock, 999, 2, true))!.tents.length,
      2,
    );
    assert.equal((await api.getDeskAdmin(26))!.totalPages, 26);
    for (const card of cards) await api.voidAdminDeskTent(card.code);
    assert.equal(
      (await db`SELECT 1 FROM mcp_desk_batch_keys WHERE batch_id=${batch}`)
        .length,
      0,
    );
    assert.ok(
      (await api.getPrintableDeskBatch(batch, 1, 12, true))!.tents.every(
        (card) => card.claimCode === null,
      ),
    );
    const { provisionDeskTentPilot } =
      await import("../src/lib/desk-tent-pilot");
    const { randomBytes } = await import("node:crypto");
    const pilot = [0, 1].map(() => {
      const proof = randomBytes(16).toString("hex").toUpperCase();
      return {
        proof,
        publicCode: randomBytes(18).toString("base64url"),
        claimHash: createHash("sha256").update(proof).digest("hex"),
      };
    });
    const seed = () =>
      db.begin(async (tx) => {
        await provisionDeskTentPilot(tx);
      });
    const previousEnv = process.env.VERCEL_ENV,
      previousManifest = process.env.DESK_TENT_PILOT_MANIFEST;
    try {
      process.env.DESK_TENT_PILOT_MANIFEST = JSON.stringify(
        pilot.map(({ publicCode, claimHash }) => ({ publicCode, claimHash })),
      );
      process.env.VERCEL_ENV = "preview";
      await seed();
      assert.deepEqual(await api.resolveDeskTent(pilot[0].publicCode), {
        state: "inactive",
      });
      process.env.VERCEL_ENV = "production";
      await seed();
      await seed();
      const [issued] =
        await db`SELECT batch_id FROM mcp_desk_tents WHERE public_code=${pilot[0].publicCode}`;
      assert.ok(issued);
      const slips = await api.getPrintableDeskBatch(
        issued.batch_id,
        1,
        2,
        true,
      );
      assert.ok(slips);
      assert.equal(slips.batch.privateReprint, false);
      assert.deepEqual(
        slips.tents.map((t) => [t.position, t.status, t.claimCode]),
        [
          [1, "shipped", null],
          [2, "shipped", null],
        ],
      );
      await api.claimDeskTent(mod.id, pilot[0].publicCode, pilot[0].proof);
      await api.voidAdminDeskTent(pilot[1].publicCode);
      await seed();
      assert.deepEqual(await api.resolveDeskTent(pilot[0].publicCode), {
        state: "active",
        handle: mod.handle,
      });
      assert.deepEqual(await api.resolveDeskTent(pilot[1].publicCode), {
        state: "inactive",
      });
      const stored =
        await db`SELECT claim_hash FROM mcp_desk_tents WHERE batch_id=${issued.batch_id}`;
      assert.equal(stored.length, 2);
      assert.ok(stored.every((t) => t.claim_hash === null));
    } finally {
      if (previousEnv === undefined) delete process.env.VERCEL_ENV;
      else process.env.VERCEL_ENV = previousEnv;
      if (previousManifest === undefined)
        delete process.env.DESK_TENT_PILOT_MANIFEST;
      else process.env.DESK_TENT_PILOT_MANIFEST = previousManifest;
    }
  },
);
