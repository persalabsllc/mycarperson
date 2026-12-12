import Link from "next/link";
import { ArrowDown, ArrowRight, ArrowUp, ArrowUpRight, BriefcaseBusiness, LockKeyhole, UsersRound } from "lucide-react";
import { FeedComposer, RemoveFeedItem, ShareJobToNetwork, ShareUpdateToNetwork } from "@/components/feed-actions";
import { MessageTime } from "@/components/message-activity";
import { Avatar } from "@/components/profile-card";
import { getNetworkFeed } from "@/lib/feed";
import type { FeedItem, FeedJob } from "@/lib/feed-types";
import { pendingIntroCount } from "@/lib/job-referrals";
import { parseFeedCursor } from "@/lib/feed-validation";
import styles from "@/components/feed.module.css";

export const dynamic = "force-dynamic";
export const metadata = { title: "Across the Lot", robots: { index: false, follow: false } };

const activityLabels: Record<FeedItem["kind"], string> = {
  update: "posted an update",
  job: "posted a job opening",
  "shared-job": "shared an opening",
  "shared-update": "shared an update",
};

function Opening({ job }: { job: FeedJob }) {
  return <Link className={styles.opening} href={`/account/careers/${job.id}`}>
    <span className={styles.openingIcon}><BriefcaseBusiness size={22} aria-hidden="true" /></span>
    <div><strong>{job.title}</strong>
      <span>{[job.dealership, job.location, job.department].filter(Boolean).join(" · ")}</span>
    </div>
    <ArrowUpRight className={styles.openingArrow} size={20} aria-hidden="true" />
  </Link>;
}

function Activity({ item }: { item: FeedItem }) {
  const { author, original } = item;
  return <article className={styles.entry}>
    <header className={styles.byline}>
      <Avatar name={author.name} color="blue" photo={author.photo || undefined} />
      <div><p><Link className={styles.member} href={`/${author.handle}`}>{author.name}</Link>
        {" "}<span>{activityLabels[item.kind]}</span></p>
        <MessageTime value={item.createdAt} />
      </div>
      {item.mine && item.kind !== "job" && <RemoveFeedItem id={item.id} />}
    </header>
    {item.text && <p className={styles.bodyText}>{item.text}</p>}
    {item.job && <Opening job={item.job} />}
    {original && <blockquote className={styles.quote}>
      <Link className={styles.member} href={`/${original.author.handle}`}>{original.author.name}</Link>
      <p>{original.text}</p>
    </blockquote>}
    {item.canShare && (item.job
      ? <ShareJobToNetwork jobId={item.job.id} />
      : <ShareUpdateToNetwork updateId={original?.id ?? item.id} />)}
  </article>;
}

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
      {!cursor && <FeedComposer />}
      <section aria-labelledby="activity-heading">
        <div className={styles.activityHeading}>
          <h2 id="activity-heading">{cursor ? "Earlier activity" : "Latest activity"}</h2>
          {cursor && <Link className="text-link" href="/account/feed"><ArrowUp size={15} aria-hidden="true" /> Back to latest</Link>}
        </div>
        {items.length > 0 ? <div className={styles.entries}>{items.map(item =>
          <Activity key={`${item.kind}-${item.id}`} item={item} />)}</div> :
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
