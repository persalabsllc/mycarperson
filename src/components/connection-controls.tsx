"use client";

import { useActionState } from "react";
import Link from "next/link";
import { Check, Clock3, MessageSquare, Pencil, UserPlus, UsersRound } from "lucide-react";
import { connectionAction } from "@/app/account/network/actions";
import type { Relationship } from "@/lib/connection-types";
import styles from "./network.module.css";

type Props = {
  handle: string;
  status: Relationship;
  revision: string;
  inNetwork?: boolean;
};

export function ConnectionControls({ handle, status, revision, inNetwork = false }: Props) {
  const [result, action, pending] = useActionState(connectionAction, {});
  if (status === "self") {
    return <div className={styles.controls}>
      <Link href="/studio" className="button button-blue compact"><Pencil size={15} /> Edit profile</Link>
      <Link href="/account/network" className="button button-outline compact"><UsersRound size={16} /> My network</Link>
    </div>;
  }
  if (status === "guest" || status === "unpublished") {
    const guest = status === "guest";
    return <Link className="button button-outline compact"
      href={guest ? `/account?mode=login&returnTo=${encodeURIComponent("/" + handle)}` : "/studio"}>
      <UserPlus size={16} /> {guest ? "Sign in to connect" : "Publish your profile to connect"}
    </Link>;
  }

  return <form action={action} className={styles.actionForm}>
    <input type="hidden" name="handle" value={handle} />
    <input type="hidden" name="revision" value={revision} />
    <div className={styles.controls}>
      {status === "none" && <button name="action" value="request" className="button button-blue compact" disabled={pending}>
        <UserPlus size={16} /> Connect
      </button>}
      {status === "outgoing" && <>
        {!inNetwork && <span className={styles.state}><Clock3 size={16} /> Request sent</span>}
        <button name="action" value="cancel" className="button button-outline compact" disabled={pending}>Cancel request</button>
      </>}
      {status === "incoming" && <>
        {!inNetwork && <span className={styles.state}>Wants to connect</span>}
        <button name="action" value="accept" className="button button-blue compact" disabled={pending}>Accept</button>
        <button name="action" value="decline" className="button button-outline compact" disabled={pending}>Decline</button>
      </>}
      {status === "connected" && (
        <Link href={`/account/messages/${handle}`} className="button button-blue compact" prefetch={false}>
          <MessageSquare size={15} aria-hidden="true" /> Message
        </Link>
      )}
      {status === "connected" && (inNetwork
        ? <button name="action" value="disconnect" className="button button-outline compact" disabled={pending}
            onClick={event => { if (!window.confirm("Remove this connection? Your conversation will be hidden for both of you until you reconnect.")) event.preventDefault(); }}>
            Remove connection
          </button>
        : <><span className={styles.state}><Check size={16} /> Connected</span><Link className="text-link" href="/account/network">My network</Link></>)}
    </div>
    {result.error && <p className={styles.error} role="alert">{result.error}</p>}
    <span className="sr-only" role="status">{pending ? "Updating connection…" : result.message}</span>
  </form>;
}
