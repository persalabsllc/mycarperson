import Link from "next/link";
import { ArrowDown, ArrowUp, LockKeyhole } from "lucide-react";
import { FeedActivityList } from "./feed-activity";
import { FeedComposer } from "./feed-actions";
import type { FeedPage } from "@/lib/feed-types";
import styles from "./profile-feed.module.css";

type Props = {
  feed: FeedPage;
  handle: string;
  firstName: string;
  own: boolean;
  earlier: boolean;
};

export function ProfileFeed({ feed, handle, firstName, own, earlier }: Props) {
  const url = "/" + handle + "?tab=feed";
  return <section id="feed" className={styles.panel} aria-labelledby="profile-feed-heading">
    <div className={styles.heading}>
      <h2 id="profile-feed-heading">{own ? "Your feed" : firstName + "’s feed"}</h2>
      <span className={styles.audience}><LockKeyhole size={14} aria-hidden="true" />Connections only</span>
    </div>
    {own && !earlier && <FeedComposer />}
    <div className={styles.activity}>
      {earlier && <Link prefetch={false} className="text-link" href={url + "#feed"}>
        <ArrowUp size={15} aria-hidden="true" />Back to latest
      </Link>}
      {feed.items.length > 0 ? <FeedActivityList items={feed.items} /> : <p className={styles.empty}>
        {earlier ? "There’s no earlier activity to show." : own ? "Your updates and the openings you post or share will appear here." : "No activity to show yet."}
      </p>}
      {feed.nextCursor && <Link prefetch={false} className={styles.older} href={url + "&before=" + encodeURIComponent(feed.nextCursor) + "#feed"}>
        Earlier activity <ArrowDown size={15} aria-hidden="true" />
      </Link>}
    </div>
  </section>;
}
