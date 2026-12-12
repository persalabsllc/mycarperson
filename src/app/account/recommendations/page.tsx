import Link from "next/link";
import { ArrowLeft, BriefcaseBusiness } from "lucide-react";
import { getRecommendationDashboard } from "@/lib/recommendations";
import type { RecommendationItem } from "@/lib/recommendation-types";
import { RecommendationDecision, RequestRecommendationForm, WriteRecommendation } from "@/components/recommendation-forms";
import styles from "@/components/recommendations.module.css";

export const dynamic = "force-dynamic";
export const metadata = { title: "Coworker recommendations", robots: { index: false, follow: false } };

function Status({ item, received }: { item: RecommendationItem; received: boolean }) {
  if (!item.attached) return <span className={styles.status}>Archived job</span>;
  const statuses = {
    pending: received ? "Awaiting your reply" : "Awaiting reply",
    submitted: item.visible ? "Shown on profile" : item.decided || received ? "Private" : "Ready for your review",
    cancelled: "Canceled", withdrawn: "Withdrawn", declined: "Declined", expired: "Expired",
  };
  return <span className={styles.status}>{statuses[item.status]}</span>;
}

function RecommendationCard({ item, received }: { item: RecommendationItem; received: boolean }) {
  const controls = { id: item.id, revision: item.revision };
  const personName = received ? item.ownerName : item.response?.name ?? item.recipientName;
  const handle = received ? item.ownerHandle : item.recipientHandle;
  return <article id={`recommendation-${item.id}`} className={styles.card}>
    <div className={styles.cardTop}>
      <div><h3>{handle ? <Link href={`/${handle}`}>{personName}</Link> : personName}</h3>
        <p className={styles.job}>{item.jobTitle} at {item.company}{item.jobDates && <> · {item.jobDates}</>}</p>
      </div>
      <Status item={item} received={received} />
    </div>
    {item.response && <>
      <blockquote className={styles.quote}>{item.response.text}</blockquote>
      <p className={styles.credit}>{item.response.name} · {item.response.role}{!item.response.memberHandle && " · Invited contributor"}</p>
    </>}
    {item.attached && item.status === "pending" && (received ? <>
      <details className={styles.details}>
        <summary>Write a recommendation</summary>
        <WriteRecommendation {...controls} ownerName={item.ownerName} />
      </details>
      <RecommendationDecision {...controls} decision="decline" label="Decline request" />
    </> : <RecommendationDecision {...controls} decision="cancel" label="Cancel request" />)}
    {item.status === "submitted" && (received ?
      <RecommendationDecision {...controls} decision="withdraw" label="Withdraw recommendation" /> :
      item.attached && <div className={styles.actions}>
        {item.visible ? <RecommendationDecision {...controls} decision="hide" label="Hide from profile" /> :
          <>
            <RecommendationDecision {...controls} decision="show" label="Show under this job" />
            {!item.decided && <RecommendationDecision {...controls} decision="hide" label="Keep private" />}
          </>}
      </div>
    )}
  </article>;
}

export default async function RecommendationsPage({ searchParams }: { searchParams: Promise<{ job?: string }> }) {
  const [data, params] = await Promise.all([getRecommendationDashboard(), searchParams]);
  return <div className={`page-width inner-page ${styles.page}`}>
    <Link href="/studio" className={`text-link ${styles.back}`}><ArrowLeft size={15} /> Profile studio</Link>
    <header className={styles.heading}>
      <h1>Coworker recommendations</h1>
      <p>Ask someone you worked with to recommend you for a specific job. You choose which responses appear on your profile.</p>
    </header>
    {data.viewer === "guest" ? <Link className="button button-blue compact" href="/account?mode=login&returnTo=%2Faccount%2Frecommendations">Sign in</Link> :
      data.viewer === "unpublished" ? <section className={styles.panel}>
        <h2>Publish your profile first</h2>
        <p>Add your work history in the studio, then publish to request recommendations for those positions.</p>
        <Link className="button button-blue compact" href="/studio#work-history">Open work history</Link>
      </section> : <>
        {data.incoming.length > 0 && <section className={styles.section} aria-labelledby="recommendations-incoming">
          <h2 id="recommendations-incoming">Requests for you</h2>
          {data.incoming.map(item => <RecommendationCard key={item.id} item={item} received />)}
        </section>}
        {data.outgoing.length > 0 && <section className={styles.section} aria-labelledby="recommendations-sent">
          <h2 id="recommendations-sent">Your requests and responses</h2>
          {data.outgoing.map(item => <RecommendationCard key={item.id} item={item} received={false} />)}
        </section>}
        <section className={styles.panel} id="request" aria-labelledby="request-heading">
          <h2 id="request-heading">Request a recommendation</h2>
          {data.jobs.length > 0 ? <RequestRecommendationForm jobs={data.jobs} contacts={data.contacts} preferredJob={params.job} /> : <>
            <p>Save and publish a position in Work history first. For your current dealership, choose <strong>Add current role dates</strong>.</p>
            <Link className="button button-blue compact" href="/studio#work-history"><BriefcaseBusiness size={15} /> Add work history</Link>
          </>}
        </section>
      </>}
  </div>;
}
