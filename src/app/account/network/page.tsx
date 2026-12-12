import Link from "next/link";
import { ArrowUpRight, DoorOpen, UsersRound } from "lucide-react";
import { myNetworkInvites } from "@/lib/network-invites";
import { getNetwork } from "@/lib/network";
import type { NetworkPerson } from "@/lib/connection-types";
import { Avatar } from "@/components/profile-card";
import { MemberActivityLinks } from "@/components/member-activity-links";
import { InviteColleague } from "@/components/invite-colleague";
import { ConnectionControls } from "@/components/connection-controls";
import styles from "@/components/network.module.css";

export const metadata = { title: "My network", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

type Group = "incoming" | "outgoing" | "connected";
function PeopleList({ people, group, title, empty }: { people: NetworkPerson[]; group: Group; title: string; empty: string }) {
  return <section className={styles.section} aria-labelledby={group}>
    <h2 id={group}>{title} <span className={styles.count}>{people.length}</span></h2>
    {people.length === 0 ? <p className={styles.empty}>{empty}</p> :
      <ul className={styles.list}>{people.map(person => <li id={`member-${person.handle}`} key={person.handle} className={styles.person}>
        <Link className={styles.identity} href={`/${person.handle}`}>
          <Avatar name={person.name} color="blue" photo={person.photo || undefined}/>
          <div><strong>{person.name}</strong><span>{person.role} at {person.dealership}</span></div>
        </Link>
        <ConnectionControls handle={person.handle} status={group} revision={person.revision} inNetwork />
      </li>)}</ul>}
  </section>;
}

export default async function NetworkPage() {
  const [data, invitations] = await Promise.all([getNetwork(), myNetworkInvites()]);
  return <div className={`page-width inner-page ${styles.page}`}>
    <header className={styles.heading}>
      <div><h1>My network</h1>
        <p>{data.viewer === "guest" ? "Sign in to see your connections and requests." :
          data.viewer === "unpublished" ? "Publish your profile so other automotive professionals can connect with you." :
          "Manage your connections with other automotive professionals."}</p>
      </div>
      {data.viewer === "published" && <Link className="button button-blue compact" href="/"><UsersRound size={17} /> Find professionals</Link>}
    </header>
    {data.viewer === "published" ? <>
      <nav className="studio-section-links" aria-label="Member tools"><MemberActivityLinks /><Link href="/account/break-rooms"><DoorOpen size={16} aria-hidden="true" /> Break Rooms</Link></nav>
      <PeopleList title="Received requests" group="incoming" people={data.incoming} empty="You have no incoming requests." />
      <PeopleList title="Connections" group="connected" people={data.connections} empty="Find a professional in the directory and choose Connect on their profile." />
      <PeopleList title="Sent requests" group="outgoing" people={data.outgoing} empty="You have no pending outgoing requests." />
      <InviteColleague invitations={invitations} />
    </> : <Link className="button button-blue" href={data.viewer === "guest" ? "/account?mode=login&returnTo=%2Faccount%2Fnetwork" : "/studio"}>
      {data.viewer === "guest" ? "Sign in" : "Open profile studio"} <ArrowUpRight size={16} />
    </Link>}
  </div>;
}
