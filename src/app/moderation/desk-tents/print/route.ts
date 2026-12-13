import { randomBytes } from "node:crypto";
import { getCurrentAccount } from "@/lib/auth";
import { canModerate } from "@/lib/customer-reviews";
import { deskTentPrintOrigins } from "@/lib/desk-tent-origin";
import { getPrintableDeskBatch } from "@/lib/desk-tents";
import { DeskTentError } from "@/lib/desk-tent-types";
import { escapeForPrint as escape, insertSheet, maxPrintCount, tentSheet } from "@/lib/desk-tent-artwork";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const privateHeaders = {
  "Cache-Control": "private, no-store, max-age=0",
  "X-Robots-Tag": "noindex, nofollow, noarchive",
  "Referrer-Policy": "no-referrer",
  "Vary": "Cookie",
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
};

const printStyles = `
  *{box-sizing:border-box}body{margin:0;background:#e4e8ee;color:#132034;font:16px/1.5 system-ui,sans-serif}
  .tools{max-width:8.5in;margin:16px auto 0;padding:16px;background:white;border-radius:8px}
  .tools h1{font-size:22px;margin:0 0 6px}.tools p{margin:6px 0}.tools nav{display:flex;align-items:center;flex-wrap:wrap;gap:14px;margin-top:12px}
  .tools button{font:inherit;font-weight:650;border:0;padding:9px 16px;border-radius:7px;background:#245cff;color:white;cursor:pointer}
  .tools a{color:#1746d2}.sheet{display:block;width:8.5in;height:auto;max-width:100%;margin:16px auto;background:white}
  @page{size:letter portrait;margin:0}
  @media print{html,body{margin:0;padding:0;background:white;print-color-adjust:exact;-webkit-print-color-adjust:exact}
    .tools{display:none}.sheet{display:block;max-width:none;width:8.5in;height:11in;margin:0;padding:0;break-inside:avoid;break-after:page}
    .sheet:last-child{break-after:auto}}
`;

function failure(message: string, status: number) {
  return new Response(message, { status, headers: { ...privateHeaders, "Content-Type": "text/plain; charset=utf-8" } });
}

function integer(value: string | null, fallback: number) {
  if (value === null) return fallback;
  return /^[1-9]\d{0,3}$/.test(value) ? Number(value) : 0;
}

export async function GET(request: Request) {
  if (!canModerate(await getCurrentAccount())) return failure("Not found.", 404);
  const url = new URL(request.url);
  const params = url.searchParams;
  const batchId = params.get("batch") ?? "";
  const part = params.get("part") ?? "tent";
  const start = integer(params.get("start"), 1);
  const count = integer(params.get("count"), maxPrintCount);
  if (!/^[a-f0-9-]{36}$/i.test(batchId) || !["tent", "insert"].includes(part) ||
      start < 1 || start > 1000 || count < 1 || count > maxPrintCount) {
    return failure("Choose a batch and a print range of 1–40 kits.", 400);
  }
  const origins = await deskTentPrintOrigins();
  const origin = params.get("origin") ?? origins[0];
  if (!origins.includes(origin)) return failure("Choose a configured MyCarPerson QR destination.", 400);

  let data;
  try {
    data = await getPrintableDeskBatch(batchId, start, count, part === "insert");
  } catch (err) {
    return failure(err instanceof DeskTentError ? err.message : "Print data is unavailable. Please try again.", 503);
  }
  if (!data) return failure("Print batch not found.", 404);
  if (start > data.batch.count) return failure("The first kit is outside this batch.", 400);
  if (part === "insert" && !data.batch.privateReprint) return failure("Private inserts for this batch were issued separately.", 409);

  const now = Date.now();
  const kits = data.tents.filter(kit => kit.status !== "void" &&
    (kit.status === "claimed" || new Date(kit.expiresAt).getTime() > now) &&
    (part === "tent" || Boolean(kit.claimCode)));
  const eligible = new Set(kits.map(kit => kit.position));
  const skipped = data.tents.filter(kit => !eligible.has(kit.position)).map(kit => kit.position);
  const sheets: string[] = [];
  if (part === "tent") {
    for (const kit of kits) sheets.push(tentSheet(data.batch, { code: kit.code, position: kit.position }, origin));
  } else {
    for (let offset = 0; offset < kits.length; offset += 4) {
      sheets.push(insertSheet(data.batch, kits.slice(offset, offset + 4), origin));
    }
  }
  const end = Math.min(start + count - 1, data.batch.count);
  const rangeLink = (next: number, label: string) => {
    const nextParams = new URLSearchParams(params);
    nextParams.set("start", String(next));
    return `<a href="?${escape(nextParams.toString())}">${label}</a>`;
  };
  const title = part === "tent" ? "Public desk tents" : "Private activation inserts";
  const nonce = randomBytes(16).toString("base64");
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
    <title>${title} · ${escape(data.batch.id.slice(0, 8))} · ${start}–${end}</title><style>${printStyles}</style></head><body>
    <section class="tools"><h1>${title}</h1><p>Batch ${escape(data.batch.label || data.batch.id.slice(0, 8))} · Kits ${start}–${end} of ${data.batch.count} · ${kits.length} printable</p>
    <p>${part === "tent" ? "Print single-sided on US Letter at 100%, with page headers and footers off. Trim the outer frame, fold at the marks, and tape the base flaps together."
      : "Print single-sided on US Letter at 100%. Cut along the borders. Pack each insert with the tent bearing the same kit number. Keep the private codes out of public view."}</p>
    <p>QR destination: ${escape(origin)}</p>
    ${skipped.length ? `<p>Skipped kit positions: ${skipped.join(", ")}. ${part === "tent" ? "These codes are void or expired." : "Their private codes are unavailable."}</p>` : ""}
    <nav>${sheets.length ? '<button type="button" id="print">Print or save PDF</button>' : ""}${start > 1 ? rangeLink(Math.max(1, start - count), "Previous range") : ""}
    ${end < data.batch.count ? rangeLink(end + 1, "Next range") : ""}<a href="/moderation/desk-tents?batch=${escape(batchId)}#print">Back to fulfillment</a></nav></section>
    ${sheets.join("")}<script nonce="${nonce}">document.getElementById('print')?.addEventListener('click',()=>window.print())</script></body></html>`;
  return new Response(html, { headers: { ...privateHeaders, "Content-Type": "text/html; charset=utf-8",
    "Content-Security-Policy": `default-src 'none'; style-src 'unsafe-inline'; script-src 'nonce-${nonce}'; base-uri 'none'; frame-ancestors 'none'`,
  } });
}
