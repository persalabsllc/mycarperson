"use client";

import { useActionState, useEffect, useId, useState } from "react";
import Link from "next/link";
import { Copy, Link2, Send } from "lucide-react";
import { recommendationAction, requestRecommendation } from "@/app/account/recommendations/actions";
import { publicLink } from "@/lib/public-link";
import styles from "./recommendations.module.css";

function Feedback({ result }: { result: { error?: string; message?: string } }) {
  if (result.error) return <p role="alert" className={styles.error}>{result.error}</p>;
  if (result.message) return <p role="status" className={styles.success}>{result.message}</p>;
  return null;
}

function PrivateLink({ path, withdrawal = false }: { path: string; withdrawal?: boolean }) {
  const [copiedPath, setCopiedPath] = useState("");
  const id = useId();
  const url = publicLink(path);
  return <div className={styles.privateLink}>
    <label htmlFor={id}>{withdrawal ? "Your private withdrawal link" : "Private invitation link"}</label>
    <input id={id} type="text" value={url} readOnly onFocus={event => event.target.select()} />
    <p>{withdrawal
      ? "Save this link for yourself. Anyone with it can withdraw your recommendation."
      : "Copy the full link before leaving this page. Send it directly to the person you asked."}</p>
    <button type="button" className="button button-outline compact" onClick={async () => {
      try { await navigator.clipboard.writeText(url); setCopiedPath(path); }
      catch { const field = document.getElementById(id) as HTMLInputElement | null; field?.focus(); field?.select(); }
    }}><Copy size={15} aria-hidden />{copiedPath === path ? "Copied" : withdrawal ? "Copy withdrawal link" : "Copy invitation link"}</button>
  </div>;
}

type JobChoice = { id: string; title: string; company: string; dates: string };
type ContactChoice = { handle: string; name: string };
export function RequestRecommendationForm({ jobs, contacts, preferredJob }: {
  jobs: JobChoice[]; contacts: ContactChoice[]; preferredJob?: string;
}) {
  const [result, action, pending] = useActionState(requestRecommendation, {});
  const [channel, setChannel] = useState(contacts.length ? "member" : "external");
  const [job, setJob] = useState(jobs.some(job => job.id === preferredJob) ? preferredJob! : jobs.length === 1 ? jobs[0].id : "");
  const [handle, setHandle] = useState("");
  const [label, setLabel] = useState("");
  const [invitationFor, setInvitationFor] = useState("");
  return <form action={action} className={styles.form} onSubmit={() => {
    const position = jobs.find(position => position.id === job);
    setInvitationFor(position ? `${label.trim()} · ${position.title} at ${position.company} (${position.dates})` : "");
  }}>
    <div className="form-field">
      <label htmlFor="recommend-job">Job on your profile</label>
      <select id="recommend-job" name="jobId" value={job} onChange={event => setJob(event.target.value)} required>
        <option value="" disabled>Choose a position</option>
        {jobs.map(job => <option key={job.id} value={job.id}>{job.title} at {job.company} · {job.dates}</option>)}
      </select>
    </div>
    <fieldset className={styles.choices}>
      <legend>Who would you like to ask?</legend>
      <label><input type="radio" name="channel" value="member" checked={channel === "member"} onChange={() => setChannel("member")} /> Ask a connection</label>
      <label><input type="radio" name="channel" value="external" checked={channel === "external"} onChange={() => setChannel("external")} /> Share a private link</label>
    </fieldset>
    {channel === "member" && contacts.length > 0 && <div className="form-field">
      <label htmlFor="recommend-connection">Connection</label>
      <select id="recommend-connection" name="recipientHandle" value={handle} onChange={event => setHandle(event.target.value)} required>
        <option value="" disabled>Choose a connection</option>
        {contacts.map(person => <option key={person.handle} value={person.handle}>{person.name} (@{person.handle})</option>)}
      </select>
    </div>}
    {channel === "member" && contacts.length === 0 && <p className={styles.hint}>
      Your accepted connections will appear here. You can share a private link now or <Link className="text-link" href="/account/network">find a colleague</Link>.
    </p>}
    {channel === "external" && <div className="form-field">
      <label htmlFor="recommend-label">Who is the link for?</label>
      <input id="recommend-label" name="recipientName" value={label} onChange={event => setLabel(event.target.value)} minLength={2} maxLength={80} required placeholder="e.g. Sam, my former sales manager" />
      <small className={styles.hint}>Only you see this label. Your colleague can reply without creating an account.</small>
    </div>}
    <button className="button button-blue" disabled={pending || (channel === "member" && contacts.length === 0)}>
      {channel === "external" ? <Link2 size={16} /> : <Send size={16} />}
      {pending ? "Creating request…" : channel === "external" ? "Create private link" : "Send request"}
    </button>
    <Feedback result={result} />
    {result.path && !pending && <div>
      <p className={styles.invitationFor}>{invitationFor}</p>
      <PrivateLink path={result.path} />
    </div>}
  </form>;
}

type Decision = "show" | "hide" | "decline" | "cancel" | "withdraw";
export function RecommendationDecision({ id, revision, secret, decision, label }: {
  id: string; revision?: string; secret?: string; decision: Decision; label: string;
}) {
  const [result, action, pending] = useActionState(recommendationAction, {});
  return <form action={action} className={styles.decision} onSubmit={event => {
    if (decision === "withdraw" && !window.confirm("Withdraw your recommendation and remove it from the profile?")) event.preventDefault();
  }}>
    <input type="hidden" name="id" value={id} />
    <input type="hidden" name="action" value={decision} />
    {revision && <input type="hidden" name="revision" value={revision} />}
    {secret && <input type="hidden" name="secret" value={secret} />}
    <button type="submit" className={decision === "show" ? "button button-blue compact" : "button button-outline compact"} disabled={pending || Boolean(secret && result.message && !result.error)}>
      {pending ? "Saving…" : label}
    </button>
    <Feedback result={result} />
  </form>;
}

export function WriteRecommendation({ id, revision, secret, ownerName }: {
  id: string; revision: string; secret?: string; ownerName: string;
}) {
  const [result, action, pending] = useActionState(recommendationAction, {});
  const [decline, declineAction, declining] = useActionState(recommendationAction, {});
  const [name, setName] = useState("");
  const [role, setRole] = useState("");
  const [text, setText] = useState("");
  const [consent, setConsent] = useState(false);
  useEffect(() => {
    if (result.path && secret) {
      // Keep a personal receipt available if the author refreshes immediately after submitting.
      window.history.replaceState(window.history.state, "", result.path);
    }
  }, [result.path, secret]);
  if (result.path) return <div className={styles.responseReceipt}>
    <h2>Recommendation sent</h2>
    <p>{ownerName} can now choose whether to display it under this job.</p>
    <PrivateLink path={result.path} withdrawal />
    <RecommendationDecision id={id} decision="withdraw" secret={result.path.split("#withdraw.")[1]} label="Withdraw recommendation" />
  </div>;
  if (decline.message && !decline.error) return <p role="status" className={styles.success}>{decline.message}</p>;
  return <><form action={action} className={styles.form}>
    <input type="hidden" name="id" value={id} />
    <input type="hidden" name="action" value="submit" />
    <input type="hidden" name="revision" value={revision} />
    {secret && <>
      <input type="hidden" name="secret" value={secret}/>
      <div className="form-field"><label htmlFor={id+"-name"}>Your public name</label>
        <input name="name" id={id+"-name"} value={name} onChange={e => setName(e.target.value)} autoComplete="name" minLength={2} maxLength={80} required />
      </div>
    </>}
    <div className="form-field"><label htmlFor={id+"-role"}>Your role when you worked together</label>
      <input name="role" id={id+"-role"} value={role} onChange={e => setRole(e.target.value)} placeholder="e.g. General sales manager at Oak Street Motors" minLength={2} maxLength={120} required />
    </div>
    <div className="form-field"><label htmlFor={id+"-text"}>Your recommendation</label>
      <textarea name="text" id={id+"-text"} value={text} onChange={e => setText(e.target.value)} minLength={20} maxLength={1800} rows={5} required placeholder="Describe something you saw this person do well on the job." />
      <small className={styles.hint}>20–1,800 characters. Leave out private customer details.</small>
    </div>
    <label className={styles.consent}><input name="consent" value="yes" type="checkbox" checked={consent} onChange={e => setConsent(e.target.checked)} required />
      <span>I worked with {ownerName} in this role and give them permission to display my name, role and recommendation on their profile.</span>
    </label>
    <button className="button button-blue compact" disabled={pending || declining}><Send size={16} />{pending ? "Sending…" : "Send recommendation"}</button>
    <Feedback result={result} />
  </form>
  {secret && <form action={declineAction} className={styles.decision}>
    <input type="hidden" name="id" value={id} />
    <input type="hidden" name="revision" value={revision} />
    <input type="hidden" name="secret" value={secret} />
    <input type="hidden" name="action" value="decline" />
    <button className="button button-outline compact" disabled={pending || declining}>{declining ? "Declining…" : "Decline request"}</button>
    <Feedback result={decline} />
  </form>}
  </>;
}
