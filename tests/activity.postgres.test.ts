import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { registerHooks } from "node:module";
import test from "node:test";
import postgres from "postgres";

// Run against a local PostgreSQL role with CREATEDB. Each run owns its database.
const adminUrl = process.env.MCP_ACTIVITY_TEST_POSTGRES;
test("activity is private, reflects current sources, and paginates without losing events", { skip: !adminUrl && "set MCP_ACTIVITY_TEST_POSTGRES" }, async t => {
  const url = new URL(adminUrl!);
  assert.ok(["postgres:", "postgresql:"].includes(url.protocol) && ["127.0.0.1","[::1]"].includes(url.hostname) && !url.search);
  const name = "mcp_activity_test_" + randomUUID().replaceAll("-","");
  const admin = postgres(url.href, { max:1, onnotice() {} });
  const previous = process.env.DATABASE_URL;
  const hooks = registerHooks({resolve(specifier,context,next) {
    return next(specifier === "server-only" ? "next/dist/compiled/server-only/empty.js" : specifier,context);
  }});
  let db: postgres.Sql | undefined;
  let created = false;
  t.after(async () => {
    try { await db?.end({timeout:2}); if (created) await admin`DROP DATABASE ${admin(name)}`; }
    finally {
      await admin.end(); hooks.deregister();
      if (previous === undefined) delete process.env.DATABASE_URL;
      else process.env.DATABASE_URL = previous;
    }
  });
  await admin`CREATE DATABASE ${admin(name)}`; created = true;
  url.pathname = "/" + name;
  process.env.DATABASE_URL = url.href;
  const { database } = await import("../src/lib/database");
  const sql = db = await database();
  const { activityCount, activityComment, listActivity, readActivity } = await import("../src/lib/activity");
  const { getUnreadMessageCount, readThroughMessage, sendPrivateMessage } = await import("../src/lib/messages");
  const { createFeedUpdate } = await import("../src/lib/feed");
  const { addFeedComment, removeFeedComment } = await import("../src/lib/feed-comments");
  const { listCustomerIntros, manageCustomerIntro } = await import("../src/lib/customer-intros");

  async function member(handle: string) {
    const id = randomUUID();
    await sql`INSERT INTO mcp_records VALUES
      ('accounts',${id},${JSON.stringify({id,handle})}::text::jsonb),
      ('profiles',${id},${JSON.stringify({accountId:id,handle,draft:{name:handle}})}::text::jsonb)`;
    return { id, handle };
  }
  async function connect(a:string, b:string) {
    const revision = randomUUID();
    await sql`INSERT INTO mcp_connections(pair_key,sender,recipient,status,revision,changed_at)
      VALUES (${[a,b].sort().join(":")},${a},${b},'connected',${revision},now())`;
    return revision;
  }
  const owner = await member("avery"), writer = await member("corin"), mechanic = await member("sasha"), outsider = await member("nolan");
  const connection = await connect(owner.id,writer.id);
  await connect(owner.id,mechanic.id);

  await t.test("the member who initiated a connection gets its acceptance and other members cannot open it", async () => {
    const rows = await listActivity(owner.id,true,null);
    assert.equal(rows.length,2);
    assert.ok(rows.every(row => row.title === "Connection accepted"));
    const accepted = rows.find(row => row.key === "connected-"+connection);
    assert.ok(accepted);
    assert.equal(await readActivity(writer.id,accepted.key),undefined);
    assert.equal(await readActivity(owner.id,accepted.key),"/account/network#member-"+writer.handle);
    await readActivity(owner.id,null);
    assert.equal(await activityCount(owner.id),0);
  });

  await t.test("messages group by conversation and inbox receipts belong to the viewer", async () => {
    const send = (text:string) => sendPrivateMessage(writer.id,owner.handle,connection,randomUUID(),text);
    await send("First message");
    await send("Second message");
    assert.equal(await getUnreadMessageCount(owner.id),2);
    const rows = await listActivity(owner.id,true,null);
    assert.equal(rows.length,1); assert.equal(rows[0].title,"Private message");
    assert.equal(await activityCount(owner.id),1);
    assert.equal(await activityCount(writer.id),0);
    assert.equal(await readActivity(outsider.id,rows[0].key),undefined);
    assert.equal(await readActivity(owner.id,rows[0].key),"/account/messages/"+writer.handle);
    assert.equal(await activityCount(owner.id),0);
    assert.equal((await listActivity(owner.id,false,null))[0].unread,false);
    const newer = await send("A fresh message after the receipt");
    assert.equal(await activityCount(owner.id),1);
    assert.notEqual((await listActivity(owner.id,true,null))[0].key,rows[0].key);
    await readThroughMessage(owner.id,writer.handle,connection,newer);
    assert.equal(await getUnreadMessageCount(owner.id),0);
    assert.equal((await listActivity(owner.id,false,null)).filter(row=>row.title === "Private message").length,0);
  });

  await t.test("comment links require a current viewer and commenter, with separate reply notifications", async () => {
    const postKey = randomUUID(), rootKey = randomUUID(), replyKey = randomUUID();
    await createFeedUpdate(owner.id,postKey,"Winter hours");
    const [post] = await sql`SELECT id FROM mcp_feed_items WHERE client_id=${postKey}`;
    await addFeedComment(writer.id,"post",post.id,null,"Will the shop open on Saturdays?",rootKey);
    const [root] = await sql`SELECT id FROM mcp_feed_comments WHERE client_id=${rootKey}`;
    await addFeedComment(mechanic.id,"post",post.id,root.id,"The service lane will open at eight.",replyKey);
    const [reply] = await sql`SELECT id FROM mcp_feed_comments WHERE client_id=${replyKey}`;
    assert.equal(await activityCount(owner.id),2);
    assert.equal(await activityCount(writer.id),1);
    assert.equal(await activityCount(mechanic.id),0);
    assert.equal(await activityComment(outsider.id,reply.id),null);
    assert.equal(await readActivity(outsider.id,"comment-"+reply.id),undefined);
    assert.equal((await activityComment(writer.id,reply.id))?.parent_body,"Will the shop open on Saturdays?");
    assert.equal((await listActivity(writer.id,true,null))[0].title,"Reply to your comment");
    await readActivity(owner.id,null);
    assert.equal(await activityCount(owner.id),0);
    assert.equal(await activityCount(writer.id),1);
    assert.equal(await readActivity(writer.id,"comment-"+reply.id),"/account/activity/comments/"+reply.id);
    await removeFeedComment(mechanic.id,"post",post.id,reply.id);
    assert.equal(await activityComment(writer.id,reply.id),null);
    await sql`DELETE FROM mcp_connections WHERE revision=${connection}`;
    assert.equal(await activityComment(owner.id,root.id),null);
    assert.equal(await activityComment(writer.id,reply.id),null);
    assert.equal(await readActivity(owner.id,"comment-"+root.id),undefined);
    assert.ok(!(await listActivity(owner.id,false,null)).some(row=>row.key === "comment-"+root.id || row.key === "connected-"+connection));
  });

  await t.test("older customer introductions open directly, and unread pages preserve microseconds and tie breakers", async () => {
    // Two events at each microsecond with many events within a single millisecond.
    const now = await sql`SELECT date_trunc('day',now())-interval '1 day' AS stamp`;
    await sql`INSERT INTO mcp_customer_intros(id,owner_id,client_id,name,method,contact,need,revision,created_at)
      SELECT gen_random_uuid(),${owner.id},gen_random_uuid(),'Taylor','email','customer@example.test','Appointment request',
        gen_random_uuid(),${now[0].stamp}::timestamptz + (n/2)*interval '1 microsecond' FROM generate_series(1,65) n`;
    const ordered = await sql<{id:string;revision:string}[]>`
      SELECT id,revision FROM mcp_customer_intros WHERE owner_id=${owner.id} ORDER BY created_at DESC,id DESC`;
    const oldest = ordered[ordered.length-1];
    assert.equal(await activityCount(owner.id),65);
    const seen: string[] = [];
    let before: {date:string;key:string} | null = null;
    for (let page=0; page<4; page++) {
      const rows = await listActivity(owner.id,true,before);
      assert.ok(rows.length<=31);
      const visible = rows.slice(0,30); seen.push(...visible.map(row => row.key));
      if (rows.length<=30) break;
      const last = visible[visible.length-1];
      before = {date:last.cursor_date,key:last.key};
    }
    assert.deepEqual(seen,ordered.map(i=>"intro-"+i.id));
    assert.ok(!(await listCustomerIntros(owner.id)).items.some(row => row.id===oldest.id));
    const href = await readActivity(owner.id,"intro-"+oldest.id);
    assert.equal(href,`/account/customer-intros?intro=${oldest.id}#intro-${oldest.id}`);
    assert.deepEqual((await listCustomerIntros(owner.id,1,oldest.id)).items.map(row=>row.id),[oldest.id]);
    assert.deepEqual((await listCustomerIntros(outsider.id,1,oldest.id)).items.map(row=>row.id),[]);
    assert.equal(await readActivity(outsider.id,"intro-"+oldest.id),undefined);
    await manageCustomerIntro(owner.id,oldest.id,oldest.revision,"contacted");
    assert.equal(await readActivity(owner.id,"intro-"+oldest.id),undefined);
    await readActivity(owner.id,null);
    assert.equal(await activityCount(owner.id),0);
    assert.equal((await listActivity(owner.id,true,null)).length,0);
    assert.equal((await listActivity(owner.id,false,null)).length,31);
  });
  await t.test("only employer decisions create a new hiring alert for the candidate", async () => {
    const { persistJob, submitJobResponse, updateJobResponse, removeJobResponse } = await import("../src/lib/career-mutations");
    const job = randomUUID();
    await persistJob(owner.id,job,"",{
      title:"Service advisor", dealership:"Triangle Motors", department:"Service", location:"Kinston, NC",
      schedule:"Monday to Friday",payPlan:"$22/hour",brands:"",description:"Work with the service department on customer appointments.",
    });
    const response = async () => (await sql<{id:string;revision:string}[]>`
      SELECT id,revision FROM mcp_job_responses WHERE job_id=${job} AND applicant_id=${writer.id}`)[0];
    await submitJobResponse(writer.id,job,"","I have four years of experience.");
    assert.equal(await activityCount(writer.id),0);
    const [submitted] = await listActivity(owner.id,true,null);
    assert.equal(submitted.title,"New job applicant");
    await readActivity(owner.id,submitted.key);
    let current = await response();
    await updateJobResponse(owner.id,job,current.id,current.revision,"reviewing","Can we talk Monday?");
    const [alert] = await listActivity(writer.id,true,null);
    assert.equal(alert.title,"Hiring update");
    assert.equal(await readActivity(outsider.id,alert.key),undefined);
    assert.equal(await readActivity(writer.id,alert.key),"/account/careers/"+job+"#my-response");
    current = await response();
    await submitJobResponse(writer.id,job,current.revision,"I can also work on Saturdays.");
    assert.equal(await activityCount(writer.id),0);
    assert.equal((await listActivity(writer.id,false,null))[0].key,alert.key);
    current = await response();
    await updateJobResponse(owner.id,job,current.id,current.revision,"reviewing","What time works on Monday?");
    const [next] = await listActivity(writer.id,true,null);
    assert.notEqual(next.key,alert.key);
    current = await response();
    await removeJobResponse(writer.id,job,current.revision);
    assert.equal(await activityCount(writer.id),0);
    assert.equal(await readActivity(writer.id,next.key),undefined);
    assert.equal(await readActivity(owner.id,submitted.key),undefined);
    current = await response();
    await submitJobResponse(writer.id,job,current.revision,"Applying again after my schedule changed.");
    const [resubmitted] = await listActivity(owner.id,true,null);
    assert.equal(resubmitted.title,"New job applicant");
    assert.notEqual(resubmitted.key,submitted.key);
    assert.equal(await activityCount(writer.id),0);
  });
});
