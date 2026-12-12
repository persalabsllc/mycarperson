"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import { FileDown } from "lucide-react";
import type { RoomPost } from "@/lib/break-room-types";
import { MessageTime } from "./message-activity";
import styles from "./break-rooms.module.css";

export function RoomTranscript({ posts, older, handle }: { posts: RoomPost[]; older: boolean; handle: string }) {
  const pane = useRef<HTMLDivElement>(null);
  const follow = useRef(true);
  const last = posts.at(-1);
  useEffect(() => {
    const node = pane.current;
    if (node && !older && (follow.current || last?.author.handle === handle)) node.scrollTop = node.scrollHeight;
  }, [older, last?.id, last?.author.handle, handle]);
  return <div className={styles.transcript} ref={pane} tabIndex={0} role="region" aria-label="Room messages"
    onScroll={() => { const node = pane.current; if (node) follow.current = node.scrollHeight - node.scrollTop - node.clientHeight < 64; }}>
    {posts.length ? <ol className={styles.messages}>{posts.map(post => <li key={post.id} className={post.author.handle === handle ? styles.mine : styles.theirs}>
      <div className={styles.byline}><Link href={"/" + post.author.handle}>{post.author.name}</Link><MessageTime value={post.createdAt} /></div>
      <div className={styles.bubble}>
        {post.body && <p>{post.body}</p>}
        {post.attachment && (post.attachment.mime.startsWith("image/")
          ? <a href={post.attachment.url} target="_blank" rel="noreferrer"><img src={post.attachment.url} alt={post.attachment.name} className={styles.photo} /></a>
          : <a className={styles.download} href={post.attachment.url} download={post.attachment.name}><FileDown size={17} aria-hidden="true" />{post.attachment.name}</a>)}
        {post.shared && (post.shared.kind === "unavailable" ? <p className={styles.hint}>This shared item is unavailable to you.</p>
          : <div className={styles.sharedCard}>
            <span>{post.shared.kind === "job" ? "Shared opening" : "Shared post"}</span>
            {post.shared.kind === "job" && post.shared.url ? <Link className={styles.link} href={post.shared.url}>{post.shared.title}</Link> : <strong>{post.shared.title}</strong>}
            {post.shared.body && <p>{post.shared.body}</p>}
            {post.shared.photo && <img src={post.shared.photo} alt={post.shared.photoAlt || "Photo in the shared update"} className={styles.photo} loading="lazy" />}
            {post.shared.kind === "post" && post.shared.url && <Link className={styles.link} href={post.shared.url}>View author’s feed</Link>}
          </div>)}
      </div>
    </li>)}</ol> : <p className={styles.empty}>{older ? "No earlier messages." : "No messages yet. Say hello to the room."}</p>}
  </div>;
}
