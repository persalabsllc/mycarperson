import Link from "next/link";
import { ChevronRight, MessageSquare } from "lucide-react";
import { Avatar } from "@/components/profile-card";
import { MessageTime, RefreshMessages } from "@/components/message-activity";
import { getMessageInbox } from "@/lib/messages";
import styles from "@/components/messages.module.css";

export const metadata = { title: "Messages", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function InboxPage() {
  const inbox = await getMessageInbox();
  return <div className={`page-width inner-page ${styles.page}`}>
    <header className={styles.heading}>
      <h1>Messages</h1>
      {inbox.viewer === "member" && <Link className="text-link" href="/account/network">My network <ChevronRight size={15} /></Link>}
    </header>
    {inbox.viewer === "guest" ? (
      <div className={styles.empty}>
        <MessageSquare size={28} aria-hidden="true" />
        <p>Sign in to read and send private messages with your connections.</p>
        <Link className="button button-blue compact" href="/account?mode=login&returnTo=%2Faccount%2Fmessages">Sign in</Link>
      </div>
    ) : <>
      <RefreshMessages />
      {inbox.threads.length === 0 ? (
        <div className={styles.empty}>
          <MessageSquare size={28} aria-hidden="true" />
          <h2>No conversations yet</h2><p>Once you and a colleague connect, you can message each other here.</p>
          <Link className="button button-blue compact" href="/account/network">Find a connection</Link>
        </div>
      ) : <ul className={styles.inbox} aria-label="Conversations with connections">
        {inbox.threads.map(({ peer, latest, unread }) => <li key={peer.handle}>
          <Link className={styles.inboxRow} href={`/account/messages/${peer.handle}`} prefetch={false}>
            <Avatar name={peer.name} color="blue" photo={peer.photo ?? undefined} />
            <div className={styles.inboxBody}>
              <strong>{peer.name}</strong>
              <p>{latest ? <>{latest.mine && "You: "}{latest.text}</> : "Start a conversation"}</p>
            </div>
            <div className={styles.inboxMeta}>
              {latest && <MessageTime value={latest.sentAt} />}
              {unread > 0 && <span className={styles.unread}>{unread} unread</span>}
            </div>
            <ChevronRight size={16} aria-hidden="true" />
          </Link>
        </li>)}
      </ul>}
    </>}
  </div>;
}
