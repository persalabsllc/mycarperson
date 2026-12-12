"use client";

import { useActionState, useId, useRef, useState } from "react";
import Link from "next/link";
import { LockKeyhole, Repeat2, Send, Trash2 } from "lucide-react";
import { createUpdate, deleteFeedItem, shareFeedItem } from "@/app/account/feed/actions";
import { maxShareNoteLength, maxUpdateLength, type FeedActionResult } from "@/lib/feed-types";
import styles from "./feed.module.css";

type ShareTarget = { type: "update" | "job"; id: string };

function ActionFeedback({ result }: { result: FeedActionResult }) {
  if (result.error) return <p role="alert" className={styles.error}>{result.error}</p>;
  if (result.message) return <p role="status" className={styles.success}>{result.message}</p>;
  return null;
}

function FeedForm({ target }: { target?: ShareTarget }) {
  const fieldId = useId();
  const [text, setText] = useState("");
  const attempt = useRef<{ text: string; id: string } | null>(null);
  const maxLength = target ? maxShareNoteLength : maxUpdateLength;
  const submitLabel = !target ? "Post update" : target.type === "job" ? "Share opening" : "Share update";
  const [result, submit, pending] = useActionState(async (_state: FeedActionResult, form: FormData) => {
    const body = String(form.get("text") ?? "");
    if (!attempt.current || attempt.current.text !== body) {
      attempt.current = { text: body, id: crypto.randomUUID() };
    }
    form.set("clientId", attempt.current.id);
    try {
      if (target) {
        form.set("type", target.type);
        form.set("targetId", target.id);
      }
      const next = target ? await shareFeedItem({}, form) : await createUpdate({}, form);
      if (!next.error) {
        setText("");
        attempt.current = null;
      }
      return next;
    } catch {
      return { error: "We couldn't confirm that went through. Your draft is here so you can try again." };
    }
  }, {});

  if (target && result.message && !result.error) return <div className={styles.shared}>
    <ActionFeedback result={result} />
    <Link className="text-link" href="/account/feed">See Across the Lot</Link>
  </div>;

  return <form action={submit} className={styles.form}>
    <div className={`form-field ${styles.field}`}>
      <label htmlFor={fieldId}>{target ? "Add a note (optional)" : "Update for your connections"}</label>
      <textarea id={fieldId} name="text" rows={target ? 2 : 3}
        placeholder={target ? undefined : "Share a shop tip, a team milestone, or a question for the people you work with."}
        value={text} onChange={event => setText(event.target.value)} readOnly={pending}
        required={!target} maxLength={maxLength} aria-describedby={`${fieldId}-audience`} />
    </div>
    <div className={styles.formFooter}>
      <p id={`${fieldId}-audience`} className={styles.audience}>
        <LockKeyhole size={14} aria-hidden="true" />
        {target?.type === "update" ? "Visible to the original author and your mutual connections." : "Only your connections can see this post."}
      </p>
      <button type="submit" className="button button-blue compact" disabled={pending || (!target && !text.trim())}>
        {!target && <Send size={15} aria-hidden="true" />}
        {pending ? "Sending…" : submitLabel}
      </button>
    </div>
    <ActionFeedback result={result} />
  </form>;
}

export function FeedComposer() {
  return <div className={styles.composer}><FeedForm /></div>;
}

function ShareToNetwork({ target }: { target: ShareTarget }) {
  return <details className={styles.share}>
    <summary><Repeat2 size={16} aria-hidden="true" />
      {target.type === "job" ? "Share with network" : "Share with mutual connections"}
    </summary>
    <FeedForm target={target} />
  </details>;
}

export function ShareJobToNetwork({ jobId }: { jobId: string }) {
  return <ShareToNetwork target={{ type: "job", id: jobId }} />;
}

export function ShareUpdateToNetwork({ updateId }: { updateId: string }) {
  return <ShareToNetwork target={{ type: "update", id: updateId }} />;
}

export function RemoveFeedItem({ id }: { id: string }) {
  const [result, submit, pending] = useActionState(async (_state: FeedActionResult, form: FormData) => {
    try {
      return await deleteFeedItem({}, form);
    } catch {
      return { error: "Couldn't confirm removal. Refresh to check your post." };
    }
  }, {});
  return <form action={submit} onSubmit={event => {
    if (!window.confirm("Remove this post from Across the Lot?")) event.preventDefault();
  }}>
    <input type="hidden" name="id" value={id} />
    <button type="submit" className={styles.remove} disabled={pending}>
      <Trash2 size={14} aria-hidden="true" /> {pending ? "Removing…" : "Remove"}
    </button>
    <ActionFeedback result={result} />
  </form>;
}
