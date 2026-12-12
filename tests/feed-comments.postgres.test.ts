import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createRequire, registerHooks } from "node:module";
import test from "node:test";
import postgres from "postgres";
import { emptyDraft } from "../src/lib/draft";

// Opt in with MCP_COMMENT_TEST_POSTGRES=postgres://user@127.0.0.1:5432/postgres
// and npm test. The local role needs CREATEDB. Each run owns a new disposable DB.
const localAdmin = process.env.MCP_COMMENT_TEST_POSTGRES;

test("PostgreSQL comment workflow and privacy", { skip: !localAdmin && "set MCP_COMMENT_TEST_POSTGRES" }, async t => {
  const url = new URL(localAdmin!);
  assert.ok(["postgres:", "postgresql:"].includes(url.protocol) && ["127.0.0.1", "[::1]"].includes(url.hostname),
    "Use the loopback address of a local PostgreSQL test instance.");
  assert.equal(url.search, "", "Use a plain local test DSN without connection overrides.");
  const dbName = "mcp_comment_test_" + randomUUID().replaceAll("-", "");
  const admin = postgres(url.href, { max: 1, onnotice() {} });
  const previousUrl = process.env.DATABASE_URL;
  let created = false;
  let db: postgres.Sql | undefined;
  const hooks = registerHooks({
    resolve(specifier, context, next) {
      if (specifier === "server-only") return next("next/dist/compiled/server-only/empty.js", context);
      return next(specifier, context);
    },
  });
  t.after(async () => {
    try {
      await db?.end({timeout: 2});
      if (created) await admin`DROP DATABASE ${admin(dbName)}`;
    } finally {
      await admin.end({timeout: 2});
      hooks.deregister();
      if (previousUrl === undefined) delete process.env.DATABASE_URL;
      else process.env.DATABASE_URL = previousUrl;
    }
  });
  await admin`CREATE DATABASE ${admin(dbName)}`;
  created = true;
  url.pathname = "/" + dbName;
  process.env.DATABASE_URL = url.href;
  const require = createRequire(import.meta.url);
  let token = "";
  const requestHeaders = require("next/headers");
  t.mock.method(requestHeaders, "cookies", async () => ({ get: () => token ? {value: token} : undefined, set() {} }));
  t.mock.method(requestHeaders, "headers", async () => new Headers());
  const { database } = await import("../src/lib/database");
  db = await database();
  const { newSession } = await import("../src/lib/auth");
  const { hashPassword } = await import("../src/lib/account-credentials");
  const { mutateState } = await import("../src/lib/store");
  const { getNetwork, updateConnection } = await import("../src/lib/network");
  const { createFeedUpdate, getFeedForMember, shareToFeed, removeFeedItem } = await import("../src/lib/feed");
  const { persistJob, setJobStatus } = await import("../src/lib/career-mutations");
  const { getCareerDetail } = await import("../src/lib/careers");
  const { readThread, addFeedComment, removeFeedComment } = await import("../src/lib/feed-comments");
  const { accountAction } = await import("../src/app/account/actions");
  const password = "temporary-comment-fixture-password";
  const passwordHash = await hashPassword(password);
  const now = new Date().toISOString();

  function member(handle: string, published = true) {
    const id = randomUUID();
    return {id, handle, published, session: newSession(id)};
  }
  const owner = member("trainer"), sharer = member("manager"), tech = member("tech"), salesperson = member("sales");
  const stranger = member("visitor"), draft = member("draft", false);
  await mutateState(state => {
    for (const m of [owner, sharer, tech, salesperson, stranger, draft]) {
      state.accounts.push({id: m.id, handle: m.handle, passwordHash, recoveryHash: "", createdAt: now});
      state.sessions.push(m.session.row);
      if (m.published) state.profiles.push({
        accountId: m.id, handle: m.handle, publishedAt: now, updatedAt: now, photo: null,
        draft: {...emptyDraft, name: m.handle, slug: m.handle, dealership: "Test Automotive", city: "Kinston"},
      });
    }
  }, ["accounts","profiles","sessions"]);

  type Member = ReturnType<typeof member>;
  async function connect(a: Member, b: Member) {
    await updateConnection(a.id, b.handle, "request", "");
    await updateConnection(b.id, a.handle, "request", "");
  }
  async function disconnect(a: Member, b: Member) {
    token = a.session.token;
    const peer = (await getNetwork()).connections.find(p => p.handle === b.handle);
    assert.ok(peer);
    await updateConnection(a.id, b.handle, "disconnect", peer.revision);
  }
  async function card(a: Member, kind: "update"|"shared-update"|"shared-job", text: string) {
    const item = (await getFeedForMember(a.id)).items.find(item => item.kind === kind && item.text === text);
    assert.ok(item);
    return item.id;
  }
  async function newPost(a: Member, text: string) {
    await createFeedUpdate(a.id, randomUUID(), text);
    return card(a, "update", text);
  }
  await connect(owner, sharer);
  await connect(owner, tech);
  await connect(sharer, tech);
  await connect(sharer, salesperson);

  const post = await newPost(owner, "Shop training this Friday.");
  // Existing posts have no discussion rows. Jobs may legitimately have the
  // same UUID as a pre-existing update because they have separate identities.
  await persistJob(owner.id, post, "", {
    title: "Service advisor", dealership: "Test Automotive", department: "Service", location: "Kinston, NC",
    schedule: "Weekdays", payPlan: "$25/hour", brands: "", description: "Coordinate inspections and service for our customers.",
  });
  await shareToFeed(sharer.id, randomUUID(), "job", post, "Opening on our service drive.");
  await shareToFeed(sharer.id, randomUUID(), "update", post, "Join the training.");
  const jobShare = await card(sharer, "shared-job", "Opening on our service drive.");
  const updateShare = await card(sharer, "shared-update", "Join the training.");

  async function hasComments(actor: Member, kind: "job" | "update" | "shared-update" | "shared-job", id: string) {
    const item = (await getFeedForMember(actor.id)).items.find(item => item.kind === kind && item.id === id);
    assert.ok(item);
    return item.hasComments;
  }

  await t.test("the shared opening, direct opening, original post and reshare have distinct audiences and threads", async () => {
    assert.deepEqual((await readThread(owner.id,"post",post))?.items, []);
    assert.deepEqual((await readThread(owner.id,"job",post))?.items, []);
    await addFeedComment(owner.id,"job",post,null,"Job discussion",randomUUID());
    assert.equal(await hasComments(sharer,"job",post),true);
    assert.equal(await hasComments(sharer,"update",post),false);
    assert.equal(await hasComments(sharer,"shared-job",jobShare),false);
    await addFeedComment(owner.id,"post",post,null,"Training discussion",randomUUID());
    await addFeedComment(salesperson.id,"post",jobShare,null,"Comment on the shared opening",randomUUID());
    await addFeedComment(tech.id,"post",updateShare,null,"Comment on the reshare",randomUUID());
    assert.deepEqual((await readThread(sharer.id,"job",post))?.items.map(c => c.text), ["Job discussion"]);
    assert.deepEqual((await readThread(sharer.id,"post",post))?.items.map(c => c.text), ["Training discussion"]);
    assert.deepEqual((await readThread(sharer.id,"post",jobShare))?.items.map(c => c.text), ["Comment on the shared opening"]);
    assert.deepEqual((await readThread(sharer.id,"post",updateShare))?.items.map(c => c.text), ["Comment on the reshare"]);
    assert.equal(await readThread(salesperson.id,"post",updateShare), null);
    assert.equal(await readThread(salesperson.id,"job",post), null);
    for (const viewer of [stranger, draft]) {
      assert.equal(await readThread(viewer.id,"post",post), null);
      await assert.rejects(addFeedComment(viewer.id,"post",post,null,"Unavailable",randomUUID()));
    }
    const job = (await getCareerDetail(post))!.job;
    await setJobStatus(owner.id,post,job.revision,"closed");
    assert.equal(await readThread(sharer.id,"job",post), null);
    assert.equal(await readThread(sharer.id,"post",jobShare), null);
    await assert.rejects(addFeedComment(sharer.id,"post",jobShare,null,"Too late",randomUUID()));
    assert.equal((await readThread(sharer.id,"post",post))?.items.length, 1);
  });

  await t.test("concurrent retries, scoped replies, moderation, and deleted parent placeholders", async () => {
    const nonce = randomUUID();
    await Promise.all([1,2].map(() => addFeedComment(tech.id,"post",post,null,"Ask a technician",nonce)));
    await assert.rejects(addFeedComment(tech.id,"post",post,null,"Changed replay",nonce));
    const thread = await readThread(sharer.id,"post",post);
    assert.deepEqual(thread?.items.map(c => c.text), ["Ask a technician","Training discussion"]);
    const comment = thread!.items[0];
    await assert.rejects(addFeedComment(sharer.id,"post",updateShare,comment.id,"Wrong target",randomUUID()));
    await assert.rejects(removeFeedComment(sharer.id,"post",post,comment.id));
    await addFeedComment(sharer.id,"post",post,comment.id,"I will bring the manual.",randomUUID());
    const replies = await readThread(owner.id,"post",post,comment.id);
    assert.equal(replies?.items[0].text, "I will bring the manual.");
    await assert.rejects(addFeedComment(sharer.id,"post",post,replies!.items[0].id,"Too deep",randomUUID()));
    await removeFeedComment(tech.id,"post",post,comment.id);
    await removeFeedComment(tech.id,"post",post,comment.id);
    const hidden = (await readThread(owner.id,"post",post))!.items.find(c => c.id === comment.id);
    assert.ok(hidden?.deleted);
    assert.equal(hidden.author,null);
    assert.equal(hidden.text,"");
    assert.equal(hidden.replyCount,1);
    await assert.rejects(addFeedComment(sharer.id,"post",post,comment.id,"New reply",randomUUID()));
    await assert.rejects(addFeedComment(tech.id,"post",post,null,"Ask a technician",nonce));
    await removeFeedComment(sharer.id,"post",post,replies!.items[0].id);
    assert.ok(!(await readThread(owner.id,"post",post))?.items.some(c => c.id === comment.id));
  });

  await t.test("disconnects, post removal and account closure revoke existing discussions", async () => {
    await addFeedComment(tech.id,"post",post,null,"Technician private details",randomUUID());
    await disconnect(owner, tech);
    assert.equal(await readThread(tech.id,"post",post), null);
    assert.equal(await readThread(tech.id,"post",updateShare), null);
    assert.ok(!(await readThread(owner.id,"post",post))?.items.some(c => c.author?.handle === tech.handle));
    await assert.rejects(addFeedComment(tech.id,"post",updateShare,null,"After disconnect",randomUUID()));
    assert.equal(await hasComments(sharer,"shared-update",updateShare),false);
    await removeFeedItem(owner.id, post);
    for (const id of [post,updateShare]) {
      assert.equal(await readThread(sharer.id,"post",id), null);
      await assert.rejects(addFeedComment(sharer.id,"post",id,null,"Removed",randomUUID()));
    }
    // Removing the original and its reshare discussions must leave the job
    // discussion and its independent shared card intact, even with the same ID.
    const closed = (await getCareerDetail(post))!.job;
    await setJobStatus(owner.id,post,closed.revision,"open");
    assert.deepEqual((await readThread(sharer.id,"job",post))?.items.map(c => c.text),["Job discussion"]);
    assert.deepEqual((await readThread(sharer.id,"post",jobShare))?.items.map(c => c.text),["Comment on the shared opening"]);
    const remaining = await newPost(sharer, "Workshop agenda.");
    await addFeedComment(tech.id,"post",remaining,null,"This participant is closing their account.",randomUUID());
    const parent = (await readThread(sharer.id,"post",remaining))!.items[0];
    await addFeedComment(sharer.id,"post",remaining,parent.id,"Reply to the departing participant.",randomUUID());
    token = tech.session.token;
    const form = new FormData();
    for (const [key,value] of Object.entries({mode:"close",password,confirmation:tech.handle})) form.set(key,value);
    assert.equal((await accountAction({},form)).closed,true);
    assert.deepEqual((await readThread(sharer.id,"post",remaining))?.items, []);
    assert.equal(await readThread(sharer.id,"post",remaining,parent.id),null);
  });

  await t.test("keyset pages stay bounded and stable when another comment arrives", async () => {
    const id = await newPost(sharer, "Service department roundtable.");
    const moderators = [owner, sharer, salesperson];
    for (let index = 0; index < 21; index++) {
      const author = moderators[index % moderators.length];
      await addFeedComment(author.id,"post",id,null,"Roundtable note " + index,randomUUID());
    }
    const first = await readThread(owner.id,"post",id);
    assert.equal(first?.items.length,20);
    assert.equal(first?.items[0].text,"Roundtable note 20");
    assert.ok(first?.nextCursor);
    await addFeedComment(salesperson.id,"post",id,null,"New during pagination",randomUUID());
    const next = await readThread(owner.id,"post",id,null,first.nextCursor);
    assert.deepEqual(next?.items.map(item => item.text),["Roundtable note 0"]);
    assert.equal(next?.nextCursor,null);
    assert.equal(new Set([...first.items,...next!.items].map(item => item.id)).size,21);
  });

  await t.test("removing a comment does not reset the posting limit; valid retries still succeed", async () => {
    const id = await newPost(stranger,"Training log.");
    const nonce = randomUUID();
    await addFeedComment(stranger.id,"post",id,null,"Keep this entry",nonce);
    for (let i = 1; i < 10; i++) await addFeedComment(stranger.id,"post",id,null,"Entry " + i,randomUUID());
    const first = (await readThread(stranger.id,"post",id))!.items[0];
    await removeFeedComment(stranger.id,"post",id,first.id);
    await assert.rejects(addFeedComment(stranger.id,"post",id,null,"One too many",randomUUID()),/recently/i);
    await addFeedComment(stranger.id,"post",id,null,"Keep this entry",nonce);
    assert.equal((await readThread(stranger.id,"post",id))?.items.length,9);
  });
});
