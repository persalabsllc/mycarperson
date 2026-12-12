import Link from "next/link";
import { ArrowRight, DoorOpen, LockKeyhole } from "lucide-react";
import { getRoomLobby } from "@/lib/break-rooms";
import { roomNameLimit } from "@/lib/break-room-types";
import { RoomControl } from "@/components/break-room-controls";
import { RefreshMessages } from "@/components/message-activity";
import styles from "@/components/break-rooms.module.css";

export const dynamic = "force-dynamic";
export const metadata = { title: "Break Rooms", robots: { index: false, follow: false } };

export default async function BreakRooms() {
  const { viewer, rooms, invitations } = await getRoomLobby();
  return <div className={`page-width inner-page ${styles.page}`}>
    <header className={styles.hero}>
      <span><LockKeyhole size={14} aria-hidden="true" /> Invite-only</span>
      <h1>Break Rooms</h1>
      <p>A private place for your crew to talk, swap files and share openings.</p>
    </header>
    {viewer !== "member" ? <section className={styles.panel}>
      <h2>{viewer === "guest" ? "Sign in to open your rooms" : "Publish your profile to join a room"}</h2>
      <Link className="button button-blue compact" href={viewer === "guest" ? "/account?mode=login&returnTo=%2Faccount%2Fbreak-rooms" : "/studio"}>
        {viewer === "guest" ? "Sign in" : "Open profile studio"} <ArrowRight size={15} aria-hidden="true" />
      </Link>
    </section> : <>
      <RefreshMessages />
      {invitations.length > 0 && <section className={styles.panel} aria-labelledby="room-invites"><h2 id="room-invites">Room invitations</h2>
        <ul className={styles.list}>{invitations.map(invite => <li id={"invite-" + invite.id} key={invite.id} className={styles.invitation}>
          <div><strong>{invite.room.name}</strong><p>Invited by <Link className={styles.link} href={"/" + invite.inviter.handle}>{invite.inviter.name}</Link></p></div>
          <div className={styles.tools}><RoomControl operation="accept" roomId={invite.room.id} inviteId={invite.id} label="Accept" primary />
            <RoomControl operation="decline" roomId={invite.room.id} inviteId={invite.id} label="Decline" /></div>
        </li>)}</ul>
      </section>}
      <div className={styles.lobby}>
        <section className={styles.panel} aria-labelledby="your-rooms"><h2 id="your-rooms">Your rooms</h2>
          {rooms.length ? <ul className={styles.list}>{rooms.map(room => <li key={room.id}>
            <Link className={styles.roomLink} href={"/account/break-rooms/" + room.id}>
              <DoorOpen size={20} aria-hidden="true" /><strong>{room.name}</strong><ArrowRight size={16} aria-hidden="true" />
            </Link>
          </li>)}</ul> : <p className={styles.empty}>Start a room for the people you work with, or accept an invitation to join their conversation.</p>}
        </section>
        <section className={styles.panel} aria-labelledby="new-room"><h2 id="new-room">Start a Break Room</h2>
          <RoomControl operation="create" label="Create room" primary>
            <label className={styles.field}>Room name<input name="name" required maxLength={roomNameLimit} placeholder="e.g. Saturday service crew" /></label>
          </RoomControl>
        </section>
      </div>
    </>}
  </div>;
}
