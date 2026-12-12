import Link from "next/link";
import { ArrowUpRight, BriefcaseBusiness } from "lucide-react";
import { RemoveFeedItem, ShareJobToNetwork, ShareUpdateToNetwork } from "@/components/feed-actions";
import { getRoomChoices } from "@/lib/break-rooms";
import type { RoomChoice } from "@/lib/break-room-types";
import { ShareInRoom } from "./break-room-controls";
import { FeedDiscussion } from "@/components/feed-discussion";
import { MessageTime } from "@/components/message-activity";
import { Avatar } from "@/components/profile-card";
import type { FeedItem, FeedJob } from "@/lib/feed-types";
import styles from "./feed.module.css";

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

function Activity({ item, rooms }: { item: FeedItem; rooms: RoomChoice[] }) {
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
    {item.photo && <img className={styles.postPhoto} src={item.photo} alt={item.photoAlt || `Photo shared by ${author.name}`} loading="lazy" decoding="async" />}
    {item.job && <Opening job={item.job} />}
    {original && <blockquote className={styles.quote}>
      <Link className={styles.member} href={`/${original.author.handle}`}>{original.author.name}</Link>
      {original.text && <p>{original.text}</p>}
      {original.photo && <img className={styles.postPhoto} src={original.photo} alt={original.photoAlt || `Photo shared by ${original.author.name}`} loading="lazy" decoding="async" />}
    </blockquote>}
    {item.canShare && (item.job
      ? <ShareJobToNetwork jobId={item.job.id} />
      : <ShareUpdateToNetwork updateId={original?.id ?? item.id} />)}
    <ShareInRoom rooms={rooms} kind={item.kind === "job" ? "job" : "post"} id={item.id} />
    <FeedDiscussion source={item.kind === "job" ? "job" : "post"} itemId={item.id} hasComments={item.hasComments}
      shared={item.kind === "shared-job" || item.kind === "shared-update"} />
  </article>;
}

export async function FeedActivityList({ items }: { items: FeedItem[] }) {
  const rooms = await getRoomChoices();
  return <div className={styles.entries}>{items.map(item =>
    <Activity key={`${item.kind}-${item.id}`} item={item} rooms={rooms} />)}</div>;
}
