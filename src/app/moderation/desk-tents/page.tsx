import Link from "next/link";
import { randomUUID } from "node:crypto";
import { notFound } from "next/navigation";
import { getDeskAdmin, getPrintableDeskBatch } from "@/lib/desk-tents";
import { deskTentPrintOrigins } from "@/lib/desk-tent-origin";
import { kitReference, maxPrintCount } from "@/lib/desk-tent-artwork";
import type { DeskBatch, DeskRequest } from "@/lib/desk-tent-types";
import { FulfillForm } from "./forms";
import styles from "./desk-tents.module.css";

export const dynamic = "force-dynamic";
export const metadata = { title: "Desk tent fulfillment", robots: { index: false, follow: false } };

const notices: Record<string, string> = {
  batch: "Print batch created.", assign: "Tent assigned.", mail: "Tent marked mailed.", void: "Tent permanently voided.",
};

function date(value: string) {
  return new Date(value).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "America/New_York" });
}

function status(value: string) {
  return value === "shipped" ? "Mailed" : value[0].toUpperCase() + value.slice(1);
}

function Address({ request }: { request: DeskRequest }) {
  const address = request.address;
  if (!address) return <p className={styles.muted}>Mailing address removed.</p>;
  return <address className={styles.address}>
    {address.recipient}<br />
    {address.dealership && <>{address.dealership}<br /></>}
    {address.line1}<br />
    {address.line2 && <>{address.line2}<br /></>}
    {address.city}, {address.state} {address.zip}
  </address>;
}

function ExportForm({ batch, origins }: { batch: DeskBatch; origins: string[] }) {
  return <div id="print" className={styles.export}>
    <h3>Print {batch.label || "selected batch"}</h3>
    <p className={styles.muted}>{batch.count} kits · Batch {batch.id.slice(0, 8).toUpperCase()}. Match the kit number on the base flap to its activation insert.</p>
    <form className={styles.inputs} action="/moderation/desk-tents/print" method="get" target="_blank" rel="noopener">
      <input type="hidden" name="batch" value={batch.id} />
      <label>Print artwork<select name="part" defaultValue="tent">
        <option value="tent">Public tents · two 6 × 4 in faces</option>
        {batch.privateReprint && <option value="insert">Private activation inserts · four per sheet</option>}
      </select></label>
      <label>QR destination<select name="origin" defaultValue={origins[0]}>
        {origins.map(origin => <option key={origin} value={origin}>{origin}</option>)}
      </select></label>
      <label>First kit<input type="number" name="start" defaultValue={1} min={1} max={batch.count} required /></label>
      <label>Kits per run<input type="number" name="count" defaultValue={Math.min(maxPrintCount, batch.count)} min={1} max={Math.min(maxPrintCount, batch.count)} required /></label>
      <button className="button button-blue compact" type="submit">Open print sheets</button>
    </form>
    {!batch.privateReprint && <p className={styles.muted}>This batch’s private inserts were issued separately.</p>}
    <p className={styles.muted}>Print single-sided on US Letter at 100%, or choose Save as PDF. Each print window includes the next range when more kits remain.</p>
  </div>;
}

type Query = { page?: string; notice?: string; batch?: string };
export default async function DeskFulfillmentPage({ searchParams }: { searchParams: Promise<Query> }) {
  const query = await searchParams;
  const requestedPage = typeof query.page === "string" && /^[1-9]\d{0,5}$/.test(query.page) ? Number(query.page) : 1;
  const queue = await getDeskAdmin(requestedPage);
  if (!queue) notFound();
  const origins = await deskTentPrintOrigins();
  const page = String(queue.page);
  let selected = queue.batches[0];
  if (typeof query.batch === "string" && /^[a-f0-9-]{36}$/i.test(query.batch)) {
    const local = queue.batches.find(batch => batch.id === query.batch);
    selected = local ?? (await getPrintableDeskBatch(query.batch, 1, 1, false))?.batch ?? selected;
  }
  const stock = queue.tents.filter(tent => tent.status === "stock" && new Date(tent.expiresAt).getTime() > Date.now());
  const notification = typeof query.notice === "string" && Object.hasOwn(notices, query.notice) ? notices[query.notice] : "";
  return <div className={styles.page}>
    <Link className="text-link" href="/moderation">Back to moderation</Link>
    <h1>Desk tent fulfillment</h1>
    <dl className={styles.metrics}>
      <div><dt>Tents ever activated</dt><dd>{queue.metrics.activated}</dd></div>
      <div><dt>Tents with a visible, confirmed desk review</dt><dd>{queue.metrics.reviewed}</dd></div>
    </dl>
    {notification && <p className={styles.notice} role="status">{notification}</p>}
    <nav className={styles.jump}><a href="#requests">Mail requests</a><a href="#batches">Print batches</a><a href="#inventory">Inventory</a></nav>
    <section id="requests" className={styles.panel}><h2>Mail requests</h2>
      {queue.requests.length === 0 && <p className={styles.muted}>No mail requests on this page.</p>}
      {queue.requests.map(request => <article key={request.id} className={styles.request}>
        <div><h3>@{request.memberHandle}</h3><p>{status(request.status)} · Requested {date(request.createdAt)}</p>
          {request.shippedAt && <p>Mailed {date(request.shippedAt)}</p>}
          {request.publicCode && <p>Tent <code>{request.publicCode}</code></p>}</div>
        <Address request={request} />
        {request.status === "requested" && <FulfillForm label="Assign tent" operation="assign" values={{ requestId: request.id, page }}>
          <label>Tent code<input name="code" list="stock-codes" placeholder="Public code from the base flap" autoComplete="off" maxLength={24} minLength={24} required /></label>
        </FulfillForm>}
        {request.status === "assigned" && request.publicCode && <FulfillForm label="Mark mailed" operation="mail" values={{ code: request.publicCode, page }} />}
      </article>)}
      <datalist id="stock-codes">{stock.map(tent => <option value={tent.code} key={tent.code}>{kitReference({ id: tent.batchId, label: "" }, tent.position)}</option>)}</datalist>
    </section>
    <section id="batches" className={styles.panel}><h2>Print batches</h2>
      <FulfillForm label="Create batch" operation="batch" values={{ requestKey: randomUUID() }}>
        <label>Batch label <small>(optional)</small><input name="label" maxLength={60} placeholder="January mailing" /></label>
        <label>Number of tents<input type="number" name="count" min={1} max={1000} defaultValue={1} required /></label>
      </FulfillForm>
      {queue.batches.length > 0 && <ul className={styles.batches}>{queue.batches.map(batch =>
        <li key={batch.id}><div><strong>{batch.label || batch.id.slice(0, 8).toUpperCase()}</strong><span>{batch.count} kits · {date(batch.createdAt)}</span></div>
          <Link href={`?page=${page}&batch=${batch.id}#print`}>Print batch</Link></li>)}</ul>}
      {selected && <ExportForm batch={selected} origins={origins} />}
    </section>
    <section id="inventory" className={styles.panel}><h2>Physical inventory</h2>
      {queue.tents.length > 0 ? <div className={styles.tableScroll}><table>
        <thead><tr><th>Kit and public code</th><th>Status</th><th>Confirmed desk reviews</th><th>Fulfillment</th></tr></thead>
        <tbody>{queue.tents.map(tent => <tr key={tent.code}>
          <td><strong>{kitReference({ id: tent.batchId, label: "" }, tent.position)}</strong><code>{tent.code}</code></td>
          <td>{status(tent.status)}{tent.ownerHandle && <small>@{tent.ownerHandle}</small>}</td>
          <td>{tent.reviewCount.toLocaleString("en-US")}</td>
          <td>{(tent.status === "stock" || tent.status === "assigned") && <FulfillForm label="Mark mailed" operation="mail" values={{ code: tent.code, page }} />}
            {tent.status !== "void" && <details className={styles.cancel}><summary>Void tent</summary>
              <p>This permanently disables this QR code and its activation insert.</p>
              <FulfillForm label="Confirm void" operation="void" values={{ code: tent.code, page }} /></details>}
          </td>
        </tr>)}</tbody></table></div> : <p className={styles.muted}>No inventory on this page.</p>}
    </section>
    <nav aria-label="Fulfillment pages" className={styles.pagination}>
      {queue.page > 1 && <Link href={`?page=${queue.page - 1}`}>Previous page</Link>}
      <span>Page {queue.page} of {Math.max(queue.totalPages, 1)}</span>
      {queue.hasNext && <Link href={`?page=${queue.page + 1}`}>Next page</Link>}
    </nav>
  </div>;
}
