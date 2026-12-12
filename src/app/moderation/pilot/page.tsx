import Link from "next/link";
import { notFound } from "next/navigation";
import { getPilotReadout } from "@/lib/pilot-readout";
import styles from "./pilot.module.css";

export const metadata = { title: "Pilot results", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function PilotPage() {
  const data = await getPilotReadout();
  if (!data) notFound();
  return <div className={styles.page}>
    <Link href="/moderation">Back to moderation</Link>
    <h1>30-day pilot results</h1>
    {"error" in data ? <p role="alert">{data.error}</p> : <>
      <p>{data.configured === null ? "This baseline uses the first 20 currently published profiles, in publication order."
        : `The configured pilot includes ${data.configured} handles. ${data.counts.members} currently have published profiles.`}
        {" "}Each member’s window starts when they first published. The first 30 days include results so far for newer members.</p>
      <section><h2>Profile activation</h2><dl>
        <div><dt>Published members</dt><dd>{data.counts.members}</dd></div>
        <div><dt>Received a visible customer review</dt><dd>{data.counts.reviewed}</dd></div>
        <div><dt>Made an accepted connection still active today</dt><dd>{data.counts.connected}</dd></div>
        <div><dt>Reached either milestone</dt><dd>{data.counts.activated} of {data.counts.members}</dd></div>
      </dl></section>
      <section><h2>Fourth-week participation</h2>
        <p className={styles.stat}>{data.counts.mature ? `${data.counts.returned} of ${data.counts.mature} members took an action` : "Awaiting a completed fourth week"}</p>
        <p>Only members with 28 full days since publication enter this measure. An action on days 22–28 means sending a review invite or message, posting or commenting, posting or responding to an opening, or following up on an introduction or application. Visits alone have no recorded action.</p>
      </section>
      <section><h2>Introductions</h2><dl>
        <div><dt>Customer requests received</dt><dd>{data.counts.customerIntros}</dd></div>
        <div><dt>Marked contacted or resolved</dt><dd>{data.counts.handled} of {data.counts.customerIntros}</dd></div>
        <div><dt>Accepted career introductions to the cohort’s job openings</dt><dd>{data.counts.accepted}</dd></div>
        <div><dt>Followed by a matching application with a hiring reply</dt><dd>{data.counts.hiringReplies} of {data.counts.timedAccepted} dated introductions</dd></div>
      </dl><p>Customer requests were received and career introductions accepted during the member’s first 30 days. Older introductions without an acceptance timestamp use the request date and are excluded from the reply measure. A match requires the candidate’s application after acceptance and a hiring reply on the same opening. Outcomes reflect current records. Interviews and hires require separate confirmation.</p></section>
      <p className={styles.note}>These figures use records still available today. Account closures, withdrawals, expired requests and removed connections can change earlier counts.</p>
    </>}
  </div>;
}
