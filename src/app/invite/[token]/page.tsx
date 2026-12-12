import Link from "next/link";
import { getCurrentAccount } from "@/lib/auth";
import { networkInviteView } from "@/lib/network-invites";
import { InvitationResponse } from "@/components/invitation-response";
import styles from "@/components/network.module.css";

export const metadata = { title:"Colleague invitation", robots:{ index:false, follow:false }, referrer:"no-referrer" as const };
export const dynamic = "force-dynamic";

export default async function ColleagueInvitation({ params }: { params: Promise<{token:string}> }) {
  const [{ token }, actor] = await Promise.all([params,getCurrentAccount()]);
  const invite = await networkInviteView(actor?.id ?? null, token);
  const back = encodeURIComponent("/invite/" + token);
  if (!invite) return <section className={styles.welcome}><h1>This invitation is unavailable</h1><p>Ask your colleague for a new invitation link.</p>
    <Link className="button button-outline" href={actor ? "/account/network" : "/"}>{actor ? "My network" : "Find a professional"}</Link></section>;
  const { viewer, name, handle, role, dealership } = invite;
  const heading = viewer === "accepted" ? "Invitation accepted" : viewer === "declined" ? "Invitation declined"
    : viewer === "self" ? "Your colleague invitation" : `${name} invited you to connect`;
  return <section className={styles.welcome}>
    <h1>{heading}</h1>
    <p><Link className="text-link" href={`/${handle}`}>{name}</Link>{role && dealership ? ` · ${role} at ${dealership}` : ""}</p>
    {viewer === "guest" && <><p>Create a profile or sign in to respond to this personal invitation.</p>
      <div className={styles.controls}><Link href={`/account?mode=register&returnTo=${back}`} className="button button-blue">Create an account</Link>
        <Link href={`/account?mode=login&returnTo=${back}`} className="button button-outline">Sign in</Link></div></>}
    {(viewer === "unpublished" || viewer === "member") && <><p>{viewer === "unpublished"
      ? "Publish your professional profile, then return here to choose whether to connect."
      : "Connect to exchange private messages and see each other’s network updates."}</p>
      <InvitationResponse token={token} revision={invite.edgeRevision} unpublished={viewer === "unpublished"} /></>}
    {viewer === "self" && <p>Share this link directly with one colleague so they can respond.</p>}
    {(viewer === "accepted" || viewer === "declined" || viewer === "self") &&
      <Link className="button button-blue" href="/account/network">My network</Link>}
  </section>;
}
