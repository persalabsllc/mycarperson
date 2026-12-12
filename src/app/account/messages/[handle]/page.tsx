import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Conversation } from "@/components/message-conversation";
import { Avatar } from "@/components/profile-card";
import { getCurrentAccount } from "@/lib/auth";
import { validMessageId } from "@/lib/message-validation";
import { getMessageThread } from "@/lib/messages";
import styles from "@/components/messages.module.css";

export const metadata = { title: "Private conversation", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

type Props = { params: Promise<{ handle: string }>; searchParams: Promise<{ before?: string | string[] }> };

export default async function ThreadPage({ params, searchParams }: Props) {
  const { handle } = await params;
  const { before } = await searchParams;
  const cursor = validMessageId(before) ? before : undefined;
  const thread = await getMessageThread(handle, cursor);
  const guest = !thread && !(await getCurrentAccount());
  const returnPath = "/account/messages/" + encodeURIComponent(handle);
  return <div className={`page-width inner-page ${styles.page}`}>
    <Link className={styles.back} href="/account/messages"><ArrowLeft size={16} aria-hidden="true" /> All messages</Link>
    {thread ? <>
      <header className={styles.peerHeader}>
        <Avatar name={thread.peer.name} color="blue" photo={thread.peer.photo ?? undefined} />
        <div><h1>{thread.peer.name}</h1><Link className="text-link" href={`/${thread.peer.handle}`}>View profile</Link></div>
      </header>
      <Conversation key={thread.peer.handle + ":" + thread.revision} thread={thread} olderPage={Boolean(cursor)} />
    </> : <div className={styles.empty}>
      <h1>{guest ? "Private conversation" : "Conversation unavailable"}</h1>
      <p>{guest ? "Sign in to open your messages." : "You can message members who are currently connected with you."}</p>
      <Link className="button button-blue compact" href={guest ? "/account?mode=login&returnTo=" + encodeURIComponent(returnPath) : "/account/network"}>
        {guest ? "Sign in" : "My network"}
      </Link>
    </div>}
  </div>;
}
