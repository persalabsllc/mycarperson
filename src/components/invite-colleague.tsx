"use client";

import { useActionState, useState } from "react";
import { Link2, Share2, Copy } from "lucide-react";
import { makeInvite, revokeInvite } from "@/app/invite/actions";
import { publicLink } from "@/lib/public-link";
import type { ManagedInvite } from "@/lib/network-invite-types";
import styles from "./network.module.css";

function Revoke({ id }: { id: string }) {
  const [result, action, pending] = useActionState(revokeInvite,{});
  return <form action={action}>
    <input type="hidden" name="id" value={id} />
    <button type="submit" className="button button-outline compact" disabled={pending}>Revoke</button>
    {result.error && <p role="alert">{result.error}</p>}
  </form>;
}

export function InviteColleague({ invitations }: { invitations: ManagedInvite[] }) {
  const [result, action, pending] = useActionState(makeInvite,{});
  const [notice, setNotice] = useState("");
  const active = invitations.some(invite => invite.id === result.id);
  const url = active && result.token ? publicLink("/invite/" + result.token) : "";
  async function copy() {
    try { await navigator.clipboard.writeText(url); setNotice("Invitation link copied."); }
    catch { setNotice("Select the invitation link and copy it."); }
  }
  async function share() {
    if (typeof navigator.share !== "function") return copy();
    try { await navigator.share({title:"Connect with me on MyCarPerson",text:`${result.inviterName} invited you to connect on MyCarPerson.`,url}); }
    catch (error) { if (!(error instanceof Error && error.name === "AbortError")) await copy(); }
  }
  return <section className={styles.invite} aria-labelledby="colleague-invite-heading">
    <div><h2 id="colleague-invite-heading">Invite a colleague</h2><p>Create a personal link for one colleague. They’ll see your name and can choose to connect. The link expires in 14 days.</p></div>
    <form action={form => { setNotice(""); action(form); }} className={styles.inviteForm}>
      <label>Colleague’s name <span>(optional, for your records)</span>
        <input name="label" maxLength={64} placeholder="e.g. Jordan" /></label>
      <button type="submit" className="button button-blue compact" disabled={pending}><Link2 size={16} />{pending ? "Creating…" : "Create invitation link"}</button>
    </form>
    {result.error && <p className="notice error" role="alert">{result.error}</p>}
    {url && <div className={styles.inviteResult}>
      <label>Personal invitation link<input type="text" readOnly value={url} onFocus={event => event.currentTarget.select()} /></label>
      <div className={styles.controls}><button type="button" className="button button-blue compact" onClick={share}><Share2 size={15} />Share</button>
        <button type="button" className="button button-outline compact" onClick={copy}><Copy size={15} />Copy link</button></div>
      <p>Send it directly to your colleague. Anyone with this link can respond once.</p>
      <p role="status">{notice}</p>
    </div>}
    {invitations.length > 0 && <details className={styles.inviteList}><summary>Active invitations ({invitations.length})</summary>
      <ul>{invitations.map(invite => <li key={invite.id}><div><strong>{invite.label || "Colleague invitation"}</strong>
        <span>Expires {new Date(invite.expiresAt).toLocaleDateString("en-US",{month:"short",day:"numeric",timeZone:"UTC"})}</span></div>
        <Revoke id={invite.id} /></li>)}</ul>
    </details>}
  </section>;
}
