import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, LockKeyhole, UsersRound } from "lucide-react";
import { getRoomDetail } from "@/lib/break-rooms";
import { getCurrentAccount } from "@/lib/auth";
import { RoomComposer, RoomControl, RoomSharePicker } from "@/components/break-room-controls";
import { RoomTranscript } from "@/components/break-room-transcript";
import { RefreshMessages } from "@/components/message-activity";
import styles from "@/components/break-rooms.module.css";

export const dynamic = "force-dynamic";
export const metadata = { title: "Private Break Room", robots: { index: false, follow: false } };
type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ before?: string | string[] }> };

export default async function RoomPage({ params, searchParams }: Props) {
  const { id } = await params, { before } = await searchParams;
  const path = "/account/break-rooms/" + id;
  const cursor = typeof before === "string" && /^[a-f\d-]{36}$/i.test(before) ? before : undefined;
  const [actor, room] = await Promise.all([getCurrentAccount(), getRoomDetail(id, cursor)]);
  if (!actor) return <div className={`page-width inner-page ${styles.page}`}><h1>Private Break Room</h1>
    <Link className="button button-blue compact" href={"/account?mode=login&returnTo=" + encodeURIComponent(path)}>Sign in</Link></div>;
  if (!room) notFound();
  const leavePrompt = room.owner ? (room.members.length === 1 ? "Leave and close this empty room?" : "Leave this room? The longest-standing remaining member will take over as owner.") : "Leave this Break Room?";
  return <div className={`page-width inner-page ${styles.page}`}>
    <Link href="/account/break-rooms" className={styles.back}><ArrowLeft size={15} /> All Break Rooms</Link>
    <header className={styles.roomHeader}><div><span className={styles.private}><LockKeyhole size={13} aria-hidden="true" /> Private Break Room</span>
      <h1>{room.name}</h1></div><a className={styles.quiet} href="#members"><UsersRound size={16} /> {room.members.length} {room.members.length === 1 ? "member" : "members"}</a>
    </header>
    <div className={styles.roomLayout}>
      <section className={styles.chat} aria-label="Conversation">
        <div className={styles.chatHead}><h2>Conversation</h2><div className={styles.links}>
          {room.olderCursor && <Link href={path + "?before=" + encodeURIComponent(room.olderCursor)}>Earlier messages</Link>}
          {cursor && <Link href={path}>Back to latest</Link>}
        </div></div>
        <RoomTranscript key={id + ":" + (cursor || "")} posts={room.posts} older={Boolean(cursor)} handle={actor.handle} />
        {!cursor && <><RefreshMessages /><RoomComposer key={id} roomId={id} /><RoomSharePicker roomId={id} /></>}
      </section>
      <aside id="members" className={styles.members}>
        {room.owner && <section className={styles.panel}><h2>Invite a coworker</h2>
          {room.invitees.length ? <RoomControl operation="invite" roomId={id} label="Send invite" primary>
            <label className={styles.field}>Invite a connection<select name="handle" required defaultValue=""><option value="" disabled>Choose a connection</option>
              {room.invitees.map(person => <option key={person.handle} value={person.handle}>{person.name} (@{person.handle})</option>)}
            </select></label>
          </RoomControl> : <p className={styles.empty}>Once a coworker connects with you, you can invite them here. <Link className={styles.link} href="/account/network#colleague-invite-heading">Create a personal connection invitation</Link></p>}
          {room.pending.length > 0 && <><h3>Invitations sent</h3><ul className={styles.list}>{room.pending.map(invite => <li key={invite.id} className={styles.memberRow}>
            <span>{invite.person.name}</span><RoomControl operation="cancel" roomId={id} inviteId={invite.id} label="Cancel invite" />
          </li>)}</ul></>}
        </section>}
        <section className={styles.panel}><h2>Members</h2>
          <ul className={styles.list}>{room.members.map((person, index) => <li className={styles.memberRow} key={person.handle}>
            <div><Link href={"/" + person.handle}>{person.name}</Link>{index === 0 && <small className={styles.owner}>Owner</small>}</div>
            {room.owner && person.handle !== actor.handle && <RoomControl operation="remove" roomId={id} handle={person.handle} label="Remove member" confirm={"Remove " + person.name + " from this room?"} />}
          </li>)}</ul>
          <RoomControl operation="leave" roomId={id} label="Leave room" confirm={leavePrompt} />
        </section>
      </aside>
    </div>
  </div>;
}
