import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createRequire, registerHooks } from "node:module";
import test from "node:test";
import postgres from "postgres";

const adminUrl =
  process.env.MCP_BREAK_ROOM_TEST_POSTGRES ??
  process.env.MCP_COMMENT_TEST_POSTGRES;

test(
  "Break Room membership, invitation, media and source visibility in PostgreSQL",
  {
    skip:
      !adminUrl &&
      "set MCP_BREAK_ROOM_TEST_POSTGRES to a loopback admin database",
  },
  async (t) => {
    const url = new URL(adminUrl!);
    assert.ok(
      ["postgres:", "postgresql:"].includes(url.protocol) &&
        ["127.0.0.1", "[::1]"].includes(url.hostname),
    );
    assert.equal(url.search, "");
    const dbName = "mcp_rooms_test_" + randomUUID().replaceAll("-", "");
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
    const require = createRequire(import.meta.url);
    let token = "";
    t.mock.method(require("next/headers"), "cookies", async () => ({
      get: () => (token ? { value: token } : undefined),
    }));
    const { database } = await import("../src/lib/database");
    const db = (connection = await database());
    const { newSession } = await import("../src/lib/auth");
    const { updateConnection } = await import("../src/lib/network");
    const { removeFeedItem } = await import("../src/lib/feed");
    const api = await import("../src/lib/break-rooms");

    async function member(handle: string) {
      const id = randomUUID(),
        session = newSession(id);
      await db`INSERT INTO mcp_records(collection,record_key,document) VALUES
      ('accounts',${id},${db.json({ id, handle })}),('profiles',${id},${db.json({ accountId: id, handle, draft: { name: handle } })}),
      ('sessions',${session.row.tokenHash},${db.json(session.row)})`;
      return { id, handle, token: session.token };
    }
    const owner = await member("room-owner"),
      tech = await member("technician"),
      guest = await member("guest"),
      author = await member("poster");
    async function connect(a: typeof owner, b: typeof owner) {
      await updateConnection(a.id, b.handle, "request", "");
      await updateConnection(b.id, a.handle, "request", "");
    }
    async function disconnect(a: typeof owner, b: typeof owner) {
      const [c] =
        await db`SELECT revision FROM mcp_connections WHERE sender=${a.id} AND recipient=${b.id} OR sender=${b.id} AND recipient=${a.id}`;
      await updateConnection(a.id, b.handle, "disconnect", c.revision);
    }
    await connect(owner, tech);
    await connect(owner, author);
    const createKey = randomUUID();
    const [roomId, roomRetry] = await Promise.all([
      api.createRoom(owner.id, "Sales team", createKey),
      api.createRoom(owner.id, "Sales team", createKey),
    ]);
    assert.equal(roomId, roomRetry);
    token = owner.token;
    assert.deepEqual((await api.getRoomLobby()).rooms, [
      { id: roomId, name: "Sales team" },
    ]);
    await assert.rejects(api.inviteToRoom(owner.id, roomId, guest.handle));
    await Promise.all([
      api.inviteToRoom(owner.id, roomId, tech.handle),
      api.inviteToRoom(owner.id, roomId, tech.handle),
    ]);
    token = tech.token;
    const [oldInvite] = (await api.getRoomLobby()).invitations;
    assert.ok(oldInvite);
    assert.equal(await api.getRoomDetail(roomId), null);
    await assert.rejects(api.respondRoomInvite(guest.id, oldInvite.id, true));
    await disconnect(owner, tech);
    await connect(owner, tech);
    assert.equal((await api.getRoomLobby()).invitations.length, 0);
    await assert.rejects(api.respondRoomInvite(tech.id, oldInvite.id, true));
    await api.inviteToRoom(owner.id, roomId, tech.handle);
    const [newInvite] = (await api.getRoomLobby()).invitations;
    assert.notEqual(newInvite.id, oldInvite.id);
    await api.respondRoomInvite(tech.id, newInvite.id, true);
    await assert.rejects(api.inviteToRoom(tech.id, roomId, guest.handle));
    const attachment = new File(["Workshop notes"], "handout.txt", {
      type: "text/plain",
    });
    const key = randomUUID();
    const [post, retry] = await Promise.all([
      api.postToRoom(owner.id, roomId, key, "Read this", attachment),
      api.postToRoom(owner.id, roomId, key, "Read this", attachment),
    ]);
    assert.equal(post, retry);
    await assert.rejects(
      api.postToRoom(owner.id, roomId, key, "Changed", attachment),
    );
    assert.equal(
      (await api.getRoomMedia(post))?.bytes.toString(),
      "Workshop notes",
    );
    assert.equal((await api.getRoomDetail(roomId))?.posts.length, 1);
    token = guest.token;
    assert.equal(await api.getRoomMedia(post), null);
    assert.equal(await api.getRoomDetail(roomId), null);
    await assert.rejects(
      api.postToRoom(guest.id, roomId, randomUUID(), "outside"),
    );
    const original = randomUUID(),
      job = randomUUID();
    await db`INSERT INTO mcp_feed_items(id,author_id,client_id,kind,body) VALUES
    (${original},${author.id},${randomUUID()},'update','Only original connections see this')`;
    await db`INSERT INTO mcp_jobs(id,owner_id,title,dealership,department,location,pay_plan,schedule,description,revision)
    VALUES(${job},${owner.id},'Technician','Test Dealer','Service','NC','Hourly','Weekdays','Service vehicles',${randomUUID()})`;
    const shared = await api.shareToRoom(
      owner.id,
      roomId,
      randomUUID(),
      "post",
      original,
    );
    const sharedJob = await api.shareToRoom(
      owner.id,
      roomId,
      randomUUID(),
      "job",
      job,
    );
    token = tech.token;
    const detail = () => api.getRoomDetail(roomId);
    const getShared = async (id: string) =>
      (await detail())?.posts.find((p) => p.id === id)?.shared;
    assert.deepEqual(await getShared(shared), { kind: "unavailable" });
    assert.equal((await getShared(sharedJob))?.kind, "job");
    await connect(tech, author);
    const card = await getShared(shared);
    assert.ok(
      card?.kind === "post" && card.body.includes("Only original connections"),
    );
    await disconnect(owner, author);
    assert.deepEqual(await getShared(shared), { kind: "unavailable" });
    await connect(owner, author);
    assert.equal((await getShared(shared))?.kind, "post");
    await removeFeedItem(author.id, original);
    await db`UPDATE mcp_jobs SET status='closed' WHERE id=${job}`;
    assert.deepEqual(await getShared(shared), { kind: "unavailable" });
    assert.deepEqual(await getShared(sharedJob), { kind: "unavailable" });
    await api.removeRoomMember(owner.id, roomId, tech.handle);
    assert.equal(await api.getRoomMedia(post), null);
    assert.equal(await detail(), null);
    await assert.rejects(
      api.postToRoom(tech.id, roomId, randomUUID(), "stale window"),
    );
    await api.inviteToRoom(owner.id, roomId, tech.handle);
    const [again] = (await api.getRoomLobby()).invitations;
    await api.respondRoomInvite(tech.id, again.id, false);
    await api.inviteToRoom(owner.id, roomId, tech.handle);
    const [declined] = (await api.getRoomLobby()).invitations;
    await api.cancelRoomInvite(owner.id, declined.id);
    assert.equal((await api.getRoomLobby()).invitations.length, 0);
    await api.inviteToRoom(owner.id, roomId, tech.handle);
    const [accepted] = (await api.getRoomLobby()).invitations;
    await api.respondRoomInvite(tech.id, accepted.id, true);
    await api.leaveRoom(owner.id, roomId);
    assert.equal((await detail())?.owner, true);
    await db`DELETE FROM mcp_records WHERE collection='profiles' AND record_key=${tech.id}`;
    assert.equal(
      (await db`SELECT id FROM mcp_break_rooms WHERE id=${roomId}`).length,
      0,
    );
    assert.equal(
      (await db`SELECT post_id FROM mcp_break_room_media WHERE post_id=${post}`)
        .length,
      0,
    );
  },
);
