"use client";

import { useActionState, useEffect, useState } from "react";
import { createInvitation, moderateReview, publishReview, reportReview, revokeInvitation } from "@/app/review/actions";
import { reportReasons, type ReviewResult } from "@/lib/review-types";
import { publicLink } from "@/lib/public-link";
import styles from "./reviews.module.css";

function Feedback({ result }: { result: ReviewResult }) {
  if (result.error) return <p role="alert" className={styles.error}>{result.error}</p>;
  return result.message ? <p role="status" className={styles.status}>{result.message}</p> : null;
}

export function NewInvitation() {
  const [result, action, pending] = useActionState(createInvitation, {});
  const [copied, setCopied] = useState("");
  const link = result.path ? publicLink(result.path) : "";
  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(link);
    } catch {
      document.querySelector<HTMLInputElement>("#invitation-link")?.select();
    }
  }
  return <div>
    <form action={action} className={styles.fields}>
      <div className="form-field">
        <label htmlFor="invitation-label">Private label <span>(optional)</span></label>
        <input id="invitation-label" name="label" placeholder="e.g. Saturday delivery" maxLength={60} />
      </div>
      <button className="button button-dark compact" disabled={pending}>{pending ? "Creating…" : "Create invitation"}</button>
    </form>
    <Feedback result={result} />
    {link && <div className={styles.linkBox} role="region" aria-label="New review invitation">
      <div className="form-field">
        <label htmlFor="invitation-link">Your customer’s invitation</label>
        <input id="invitation-link" readOnly value={link} onFocus={e => e.currentTarget.select()} />
      </div>
      <button className="button button-blue compact" type="button" onClick={copy}>{copied === link ? "Copied" : "Copy invitation link"}</button>
      <p>Copy this link before leaving the page. Send it privately by text or email.</p>
    </div>}
  </div>;
}

export function RevokeLink({ id }: { id: string }) {
  const [result, action, pending] = useActionState(revokeInvitation, {});
  return <form action={action}>
    <input type="hidden" name="id" value={id} />
    <button type="submit" className="text-link" disabled={pending}>Revoke</button>
    <Feedback result={result} />
  </form>;
}

export function WriteReview({ id }: { id: string }) {
  const [result, action, pending] = useActionState(publishReview.bind(null, id), {});
  const [secret, setSecret] = useState<string | null>(null);
  useEffect(() => { setSecret(window.location.hash.slice(1)); }, []);
  if (secret === null) return <p>Opening your invitation…</p>;
  if (!/^[\w-]{43}$/.test(secret)) return <p role="alert">This link is incomplete. Open the full invitation from the original message or ask for a new one.</p>;
  return <form action={action} className={styles.writeForm}>
    <input type="hidden" name="secret" value={secret} />
    <div className="form-field">
      <label htmlFor="review-name">Your public display name</label>
      <input id="review-name" name="name" autoComplete="nickname" required minLength={2} maxLength={65} placeholder="First name and last initial" />
    </div>
    <div className="form-field">
      <label htmlFor="review-rating">Your rating</label>
      <select id="review-rating" name="rating" defaultValue="" required>
        <option value="" disabled>Choose a rating</option>
        {[5, 4, 3, 2, 1].map(value => <option key={value} value={value}>{value} {value === 1 ? "star" : "stars"}</option>)}
      </select>
    </div>
    <div className="form-field">
      <label htmlFor="review-text">Your experience</label>
      <textarea id="review-text" name="text" required minLength={10} maxLength={2000} rows={5}
        placeholder="What would another customer want to know?" />
      <small>Leave out phone numbers, addresses, and financial details.</small>
    </div>
    <label className={styles.consent}>
      <input type="checkbox" name="consent" value="yes" required />
      <span>This is my own experience. I agree to publish my display name, rating, and review on this profile.</span>
    </label>
    <Feedback result={result} />
    <button type="submit" className="button button-blue" disabled={pending}>{pending ? "Publishing…" : "Publish my review"}</button>
  </form>;
}

export function ReportReview({ id }: { id: string }) {
  const [result, action, pending] = useActionState(reportReview, {});
  return <details className={styles.report}>
    <summary>Report this review</summary>
    {result.message ? <Feedback result={result} /> : <form action={action} className={styles.fields}>
      <input type="hidden" name="id" value={id} />
      <div className="form-field">
        <label htmlFor={`reason-${id}`}>What should we look at?</label>
        <select id={`reason-${id}`} name="reason" defaultValue="" required>
          <option value="" disabled>Choose a reason</option>
          {reportReasons.map(reason => <option key={reason}>{reason}</option>)}
        </select>
      </div>
      <button className="button button-outline compact" disabled={pending}>Send report</button>
      <Feedback result={result} />
    </form>}
  </details>;
}

export function ModerateForm({ id, hidden }: { id: string; hidden: boolean }) {
  const [result, action, pending] = useActionState(moderateReview, {});
  return <form action={action} className={styles.writeForm}>
    <input type="hidden" name="id" value={id} />
    <div className="form-field">
      <label htmlFor={`note-${id}`}>Private decision note</label>
      <input name="note" id={`note-${id}`} maxLength={250} minLength={3} required />
    </div>
    <div className={styles.moderatorButtons}>
      <button className="button button-outline compact" name="status" value="visible" disabled={pending}>{hidden ? "Restore review" : "Keep visible"}</button>
      {!hidden && <button className="button button-dark compact" name="status" value="hidden" disabled={pending}>Hide review</button>}
    </div>
    <Feedback result={result} />
  </form>;
}
