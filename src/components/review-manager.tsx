import Link from "next/link";
import type { SignedInAccount } from "@/lib/account-types";
import { canModerate } from "@/lib/customer-reviews";
import { invitationOpen } from "@/lib/review-types";
import { readByField } from "@/lib/store";
import { NewInvitation, RevokeLink } from "./review-controls";
import styles from "./reviews.module.css";

export async function ReviewManager({ account }: { account: SignedInAccount }) {
  const invites = await readByField("reviewInvites", "accountId", account.id);
  const now = Date.now();
  const open = invites.filter(invite => invitationOpen(invite, now))
    .sort((a, b) => b.createdAt - a.createdAt);
  return <section className={`studio-section ${styles.manager}`} id="review-invitations">
    <h2>Invite a customer to review you</h2>
    <p>Each private link accepts one review and expires after 30 days.</p>
    <NewInvitation />
    {open.length > 0 && <details className={styles.openInvites}>
      <summary>Open invitations ({open.length})</summary>
      <ul>{open.map(invite => <li key={invite.id}>
        <div><strong>{invite.label || "Customer invitation"}</strong>
          <small>Expires {new Date(invite.expiresAt).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" })}</small></div>
        <RevokeLink id={invite.id} />
      </li>)}</ul>
    </details>}
    {canModerate(account) && <Link className="text-link" href="/moderation">Review reported content</Link>}
  </section>;
}
