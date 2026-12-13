import Link from "next/link";
import { notFound } from "next/navigation";
import { ModerateForm } from "@/components/review-controls";
import styles from "@/components/reviews.module.css";
import { getCurrentAccount } from "@/lib/auth";
import { canModerate } from "@/lib/customer-reviews";
import { readState } from "@/lib/store";

export const metadata = { title: "Review reports", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";
export default async function ModerationPage() {
  if (!canModerate(await getCurrentAccount())) notFound();
  const state = await readState(["profiles", "reviews"]);
  const reported = state.reviews.filter(review => review.reports.length > 0)
    .sort((a, b) => b.reports.at(-1)!.reportedAt.localeCompare(a.reports.at(-1)!.reportedAt));
  return <div className={styles.page}><h1>Review reports</h1>
    <nav className="studio-section-links" aria-label="Moderator tools"><Link href="/moderation/desk-tents">Desk tent fulfillment</Link><Link href="/moderation/pilot">View pilot results</Link></nav>
    <p className={styles.intro}>Assess flagged reviews for personal information, harassment, spam, or a misrepresented experience. A critical rating alone is allowed.</p>
    {reported.length === 0 && <p>No reported reviews.</p>}
    {reported.map(review => {
      const profile = state.profiles.find(item => item.accountId === review.accountId);
      return <article key={review.id} className="studio-section">
        <h2>{profile ? <Link href={`/${profile.handle}#reviews`}>{profile.draft.name}</Link> : "Unpublished profile"}</h2>
        <p className={styles.intro}>{review.name} · {review.rating}/5 stars</p>
        <p className={styles.reviewText}>{review.text}</p>
        <p>Reported for {review.reports.map(report => report.reason.toLowerCase()).join(", ")}.</p>
        <p>{review.moderation ? `Last decision: ${review.moderation.status}. ${review.moderation.note}` : "Awaiting a decision"}</p>
        <ModerateForm id={review.id} hidden={review.moderation?.status === "hidden"} />
      </article>;
    })}
  </div>;
}
