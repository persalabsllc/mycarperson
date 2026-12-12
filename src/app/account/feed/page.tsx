import Link from "next/link";
import { ArrowDown, ArrowRight, ArrowUp, BriefcaseBusiness, DoorOpen, LockKeyhole, UsersRound } from "lucide-react";
import { ActivitySummary } from "@/components/activity-summary";
import { FeedComposer } from "@/components/feed-actions";
import { FeedActivityList } from "@/components/feed-activity";
import { getNetworkFeed } from "@/lib/feed";
import { pendingIntroCount } from "@/lib/job-referrals";
import { parseFeedCursor } from "@/lib/feed-validation";
import styles from "@/components/feed.module.css";

export const dynamic = "force-dynamic";
export const metadata = { title: "Across the Lot", robots: { index: false, follow: false } };

type Search = { before?: string | string[] };

export default async function FeedPage({ searchParams }: { searchParams: Promise<Search> }) {
  const { before } = await searchParams;
  const cursor = typeof before === "string" && parseFeedCursor(before) ? before : undefined;
  const [{ viewer, items, nextCursor }, suggestions] = await Promise.all([getNetworkFeed(cursor), pendingIntroCount()]);
  return <div className={`page-width inner-page ${styles.page}`}>
    <header className={styles.hero}>
      <p className={styles.private}><LockKeyhole size={14} aria-hidden="true" />Private network</p>
      <h1>Across the Lot</h1>
      <p className={styles.intro}>Updates and job openings from your automotive connections.</p>
      {viewer === "published" && <nav className={styles.nav} aria-label="Related member tools">
        <Link href="/account/break-rooms"><DoorOpen size={16} aria-hidden="true" /> Break Rooms</Link>
        <Link href="/account/network"><UsersRound size={16} aria-hidden="true" /> My network</Link>
        <Link href="/account/careers"><BriefcaseBusiness size={16} aria-hidden="true" /> Careers</Link>
        {suggestions > 0 && <Link href="/account/careers/referrals">{suggestions} {suggestions === 1 ? "suggestion" : "suggestions"} for you <ArrowRight size={15} aria-hidden="true" /></Link>}
      </nav>}
    </header>
    {viewer !== "published" ? <section className={styles.gate}>
      <h2>{viewer === "guest" ? "Sign in to see your network" : "Publish your professional profile"}</h2>
      <p>{viewer === "guest" ? "Use your MyCarPerson account to see what your connections have shared." : "Once your profile is published, you can connect with colleagues and post here."}</p>
      <Link className="button button-blue compact" href={viewer === "guest" ? "/account?mode=login&returnTo=%2Faccount%2Ffeed" : "/studio"}>
        {viewer === "guest" ? "Sign in" : "Open profile studio"} <ArrowRight size={16} aria-hidden="true" />
      </Link>
    </section> : <>
      {!cursor && <><ActivitySummary /><FeedComposer /></>}
      <section aria-labelledby="activity-heading">
        <div className={styles.activityHeading}>
          <h2 id="activity-heading">{cursor ? "Earlier activity" : "Latest activity"}</h2>
          {cursor && <Link className="text-link" href="/account/feed"><ArrowUp size={15} aria-hidden="true" /> Back to latest</Link>}
        </div>
        {items.length > 0 ? <FeedActivityList items={items} /> :
          <div className={styles.empty}>
            <UsersRound size={24} aria-hidden="true" />
            <div><h3>{cursor ? "You’re all caught up" : "Your network is quiet"}</h3>
              <p>{cursor ? "New updates appear at the top of your feed." : "Connect with people you’ve worked with to see their updates and the openings they pass along."}</p>
              <Link className="text-link" href={cursor ? "/account/feed" : "/"}>
                {cursor ? "See latest activity" : "Find professionals"} <ArrowRight size={15} aria-hidden="true" />
              </Link>
            </div>
          </div>}
        {nextCursor && <Link className={styles.older} href={`/account/feed?before=${encodeURIComponent(nextCursor)}`}>
          Earlier activity <ArrowDown size={16} aria-hidden="true" />
        </Link>}
      </section>
    </>}
  </div>;
}
