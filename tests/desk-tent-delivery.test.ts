import test from "node:test";
import assert from "node:assert/strict";
import {registerHooks} from "node:module";
import {randomUUID} from "node:crypto";
import {mkdtemp,rm,readdir,readFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";

test("physical QR origins and the disposable review mailbox stay within their deployment", async t => {
  const hook = registerHooks({ resolve(specifier,context,next) {
    return next(specifier==="server-only" ? "next/dist/compiled/server-only/empty.js" : specifier,context);
  } });
  const env = ["VERCEL", "VERCEL_ENV", "VERCEL_BRANCH_URL","VERCEL_URL","NEXT_PUBLIC_SITE_URL",
    "DESK_REVIEW_TEST_OUTBOX","DESK_REVIEW_FROM_EMAIL","RESEND_API_KEY"];
  const saved = Object.fromEntries(env.map(key=>[key,process.env[key]]));
  for (const key of env) delete process.env[key];
  const outbox = await mkdtemp(join(tmpdir(),"desk-review-outbox-"));
  t.after(async()=>{
    hook.deregister();
    for (const key of env) {
      if (saved[key]===undefined) delete process.env[key];
      else process.env[key]=saved[key];
    }
    await rm(outbox,{recursive:true,force:true});
  });
  const {deskTentPrintOrigins,deskTentOrigin} = await import("../src/lib/desk-tent-origin");
  const {deskReviewEmailReady,sendDeskReviewConfirmation} = await import("../src/lib/desk-review-email");
  assert.deepEqual(deskTentPrintOrigins(),["https://mycarperson.vercel.app"]);
  process.env.NEXT_PUBLIC_SITE_URL="http://127.0.0.1:3287";
  process.env.DESK_REVIEW_TEST_OUTBOX=outbox;
  assert.equal(deskReviewEmailReady(),true);
  const path="/review/desk/"+randomUUID()+"#local-test-secret";
  await sendDeskReviewConfirmation("reader@example.invalid",deskTentOrigin()+path);
  const files=await readdir(outbox);
  assert.equal(files.length,1);
  const mail=JSON.parse(await readFile(join(outbox,files[0]),"utf8"));
  assert.equal(mail.confirmUrl,"http://127.0.0.1:3287"+path);
  await assert.rejects(sendDeskReviewConfirmation("reader@example.invalid","https://elsewhere.invalid"+path));
  process.env.VERCEL="1";process.env.VERCEL_ENV="production";
  assert.equal(deskReviewEmailReady(),false);
  assert.deepEqual(deskTentPrintOrigins(),["https://mycarperson.vercel.app"]);
  process.env.NEXT_PUBLIC_SITE_URL="https://future.example";
  assert.deepEqual(deskTentPrintOrigins(),["https://future.example","https://mycarperson.vercel.app"]);
  process.env.VERCEL_ENV="preview";process.env.VERCEL_URL="mycarperson-preview.vercel.app";
  assert.deepEqual(deskTentPrintOrigins(),["https://mycarperson-preview.vercel.app"]);
  assert.equal(deskReviewEmailReady(),false);
});
