import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { WriteReview } from "@/components/review-controls";
import styles from "@/components/reviews.module.css";
import { invitationOpen } from "@/lib/review-types";
import { uuidPattern } from "@/lib/review-workflow";
import { readDocument } from "@/lib/store";

export const metadata: Metadata = { title: "Your review invitation", robots: { index: false, follow: false }, referrer: "no-referrer" };
export const dynamic = "force-dynamic";

export default async function ReviewInvitationPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!uuidPattern.test(token)) notFound();
  const invite = await readDocument("reviewInvites", token);
  const profile = invite && invitationOpen(invite, Date.now()) ? await readDocument("profiles", invite.accountId) : null;
  return <div className={styles.page}>
    <section className="studio-section">
      {profile ? <>
        <h1>Review {profile.draft.name}</h1>
        <p className={styles.intro}>Share your experience with other customers.</p>
        <WriteReview id={token} />
      </> : <>
        <h1>Invitation closed</h1>
        <p className={styles.intro}>This link has expired, was revoked, or has already been used. Ask the professional for a new invitation if you still need to leave a review.</p>
      </>}
    </section>
  </div>;
}
