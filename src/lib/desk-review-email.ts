import "server-only";
import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { isAbsolute, join } from "node:path";
import { deskTentOrigin } from "./desk-tent-origin";

// The disposable test inbox is available only on an explicitly loopback site.
// A hosted preview or production deployment can never capture live email here.
function localOutbox() {
  const path = process.env.DESK_REVIEW_TEST_OUTBOX;
  if (process.env.VERCEL || process.env.VERCEL_ENV || !path || !isAbsolute(path)) return null;
  return ["localhost", "127.0.0.1", "[::1]"].includes(new URL(deskTentOrigin()).hostname) ? path : null;
}

function senderAddress() {
  const from = process.env.DESK_REVIEW_FROM_EMAIL?.trim();
  return from && /^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/.test(from) ? from : null;
}

export function deskReviewEmailReady() {
  return Boolean(localOutbox() || (process.env.RESEND_API_KEY?.trim() && senderAddress()));
}

export async function sendDeskReviewConfirmation(to: string, confirmUrl: string) {
  const url = new URL(confirmUrl);
  if (url.origin !== deskTentOrigin() || !/^\/review\/desk\/[a-f0-9-]{36}$/i.test(url.pathname) ||
      !url.hash || url.username || url.password || url.search) throw new Error("Invalid confirmation destination.");
  const outbox = localOutbox();
  if (outbox) {
    await mkdir(outbox, {recursive:true,mode:0o700});
    await writeFile(join(outbox,randomUUID()+".json"),JSON.stringify({to,confirmUrl}),{mode:0o600,flag:"wx"});
    return;
  }
  const from = senderAddress(), token = process.env.RESEND_API_KEY;
  if (!token || !from) throw new Error("Review confirmation email is unavailable.");
  const response = await fetch("https://api.resend.com/emails",{
    method:"POST", cache:"no-store", redirect:"error", signal:AbortSignal.timeout(12000),
    headers:{"Content-Type":"application/json",Authorization:"Bearer "+token,
      "Idempotency-Key":"desk-review/"+url.pathname.split("/").at(-1)},
    body:JSON.stringify({from:`MyCarPerson <${from}>`,to:[to],subject:"Confirm your MyCarPerson review",
      text:["You asked to publish a review on MyCarPerson.","Open this link within 24 hours to check your review and choose whether to publish it.",
        confirmUrl,"If you didn’t submit a review, you can ignore this email."].join("\n\n")})
  });
  if (!response.ok) throw new Error("Review confirmation email could not be sent.");
}
