import Link from "next/link";
import { ArrowLeft, QrCode } from "lucide-react";
import { getMyDeskTents } from "@/lib/desk-tents";
import { DeskAddressForm, TentManagement } from "@/components/desk-tent-controls";
import { DeskReviewCodeIssuer } from "@/components/desk-review-code";
import styles from "@/components/desk-tent.module.css";

export const dynamic = "force-dynamic";
export const metadata = { title: "My desk tent", robots: { index: false, follow: false } };
const statusNames = { requested: "Requested", assigned: "Preparing to mail", shipped: "Shipped", canceled: "Canceled" };
function date(value: string) {
  return new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" }).format(new Date(value));
}

export default async function MyDeskTent() {
  const { viewer, requests, tents } = await getMyDeskTents();
  const now = Date.now();
  const expired = new Set(tents.filter(tent => (tent.status === "assigned" || tent.status === "shipped")
    && Date.parse(tent.expiresAt) <= now).map(tent => tent.code));
  const openOrder = requests.some(request => request.status === "requested" ||
    (request.status === "assigned" && !expired.has(request.publicCode ?? "")));
  const liveKits = tents.filter(tent => tent.status === "claimed" ||
    ((tent.status === "assigned" || tent.status === "shipped") && !expired.has(tent.code)));
  return <div className={`page-width inner-page ${styles.page}`}>
    <Link className={styles.back} href="/account"><ArrowLeft size={15} aria-hidden="true" /> Account</Link>
    <header className={styles.heading}><QrCode size={29} aria-hidden="true" /><div>
      <h1>My desk tent</h1>
      <p>A QR code for your desk so customers can save your contact details and leave a review.</p>
    </div></header>
    {viewer === "guest" ? <section className={styles.panel}>
      <h2>Sign in to manage your tent</h2>
      <Link className="button button-blue" href="/account?mode=login&returnTo=%2Faccount%2Fdesk-tent">Sign in</Link>
    </section> : <>
      {liveKits.map(tent => <section className={styles.panel} key={tent.code}>
        <h2>{tent.status === "claimed" ? "Your active desk tent" : tent.status === "shipped" ? "Your tent is on its way" : "Your kit is being prepared"}</h2>
        <p className={styles.kitId}>Printed link ending in <code>{tent.code.slice(-6)}</code>{tent.claimedAt && <> · Activated {date(tent.claimedAt)}</>}</p>
        {tent.status === "claimed" ? <>
          <p>Customers who scan this tent open your profile.</p>
          <Link className={styles.link} href={"/t/" + tent.code}>Open the customer view</Link>
          <DeskReviewCodeIssuer code={tent.code} />
        </> : tent.status === "shipped" ? <>
          <p>When it arrives, use the private activation code included in the kit.</p>
          <Link className={styles.link} href={"/t/" + tent.code}>Activate this tent</Link>
        </> : <p>The fulfillment team will mark your request as shipped when it goes in the mail.</p>}
        {(tent.status === "claimed" || tent.status === "shipped") && <details className={styles.lost}>
          <summary>Lost or damaged tent?</summary>
          <p>Deactivate this printed QR code before requesting a replacement.</p>
          <TentManagement operation="deactivate" id={tent.code} />
        </details>}
      </section>)}
      {expired.size > 0 && <p className={styles.hint}>The activation period for an earlier tent has expired.</p>}
      {!openOrder && !liveKits.length && <section className={styles.panel}>
        <h2>Request a desk tent</h2><p>Enter a U.S. mailing address for the pilot. You can check fulfillment status here.</p>
        <DeskAddressForm />
      </section>}
      {requests.length > 0 && <section className={styles.panel}>
        <h2>Mailing requests</h2>
        <ul className={styles.list}>{requests.map(request => <li key={request.id}>
          <div className={styles.statusRow}><strong>{expired.has(request.publicCode ?? "") ? "Activation expired" : statusNames[request.status]}</strong>
            <time dateTime={request.createdAt}>Requested {date(request.createdAt)}</time></div>
          {request.shippedAt && <p>Shipped {date(request.shippedAt)}</p>}
          {request.address && <address>{request.address.recipient}<br />
            {request.address.dealership && <>{request.address.dealership}<br /></>}
            {request.address.line1}<br />
            {request.address.line2 && <>{request.address.line2}<br /></>}
            {request.address.city}, {request.address.state} {request.address.zip}
          </address>}
          {(request.status === "requested" || request.status === "assigned") && <TentManagement operation="cancel" id={request.id} assigned={request.status === "assigned"} />}
        </li>)}</ul>
      </section>}
      {tents.some(tent => tent.status === "void") && <p className={styles.hint}>Deactivated tents can no longer open your profile.</p>}
    </>}
  </div>;
}
