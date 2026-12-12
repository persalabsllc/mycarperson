"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition, type FormEvent } from "react";
import { Check, Clipboard, Share2 } from "lucide-react";
import { departments, type CareerResult, type Job, type JobResponse } from "@/lib/career-types";
import { publicLink } from "@/lib/public-link";
import { changeJobStatus, respondToJob, reviewJobResponse, saveJob, withdrawJobResponse } from "@/app/account/careers/actions";
import styles from "./careers.module.css";

type Action = (previous: CareerResult, data: FormData) => Promise<CareerResult>;

function useMutation(action: Action, onSaved?: (result: CareerResult) => void) {
  const [result, setResult] = useState<CareerResult>({});
  const [pending, startTransition] = useTransition();
  const router = useRouter();
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const data = new FormData(event.currentTarget);
    setResult({});
    startTransition(async () => {
      try {
        const next = await action({}, data);
        setResult(next);
        if (!next.error) {
          if (onSaved) onSaved(next);
          else router.refresh();
        }
      } catch {
        setResult({ error: "Couldn’t confirm the change. Refresh to check it, then try again." });
      }
    });
  }
  const feedback = result.error ? <p role="alert" className={styles.error}>{result.error}</p> :
    result.message ? <p role="status" className={styles.success}>{result.message}</p> : null;
  return { pending, submit, feedback };
}

type EditorProps = { job?: Job; jobId: string; dealership?: string; location?: string };
export function JobEditor({ job, jobId, dealership = "", location = "" }: EditorProps) {
  const router = useRouter();
  const path = "/account/careers/" + jobId;
  const save = useMutation(saveJob, () => {
    router.replace(path);
    router.refresh();
  });

  return <form method="post" className={styles.editor} onSubmit={save.submit}>
    <input type="hidden" name="jobId" value={jobId} />
    {job && <input type="hidden" name="revision" value={job.revision} />}
    <label>Job title<input name="title" required minLength={2} maxLength={100} defaultValue={job?.title} placeholder="e.g. Service advisor" /></label>
    <div className={styles.fieldGrid}>
      <label>Dealership or employer<input name="dealership" required minLength={2} maxLength={100} defaultValue={job?.dealership ?? dealership} /></label>
      <label>Department<select name="department" defaultValue={job?.department ?? ""} required>
        <option value="" disabled>Choose a department</option>
        {departments.map(item => <option key={item}>{item}</option>)}
      </select></label>
      <label>Location<input name="location" placeholder="City, state" required minLength={2} maxLength={100} defaultValue={job?.location ?? location} /></label>
      <label>Brands <small>(optional)</small><input name="brands" maxLength={180} defaultValue={job?.brands} placeholder="e.g. Ford, Lincoln" /></label>
    </div>
    <label>Pay plan<textarea name="payPlan" required minLength={4} maxLength={600} defaultValue={job?.payPlan} rows={2}
      placeholder="Include the range and how pay works, such as hourly, flat rate or commission." /></label>
    <label>Schedule<textarea name="schedule" required minLength={2} maxLength={300} defaultValue={job?.schedule} rows={2}
      placeholder="Include shift hours and any weekend rotation." /></label>
    <label>About the role<textarea name="description" required minLength={20} maxLength={4000} defaultValue={job?.description} rows={6}
      placeholder="What will this person do, and what experience or certifications will help them succeed?" /></label>
    {save.feedback}
    <div className={styles.actions}>
      <button className="button button-blue" disabled={save.pending}>{save.pending ? "Saving…" : job ? "Save changes" : "Publish opening"}</button>
      <Link href={job ? path : "/account/careers"} className={styles.simpleLink}>Cancel</Link>
    </div>
  </form>;
}

export function JobStatusForm({ job }: { job: Job }) {
  const change = useMutation(changeJobStatus);
  const open = job.status === "open";
  return <form method="post" onSubmit={event => {
    if (open && !window.confirm("Close this opening to new responses? You can reopen it later.")) { event.preventDefault(); return; }
    change.submit(event);
  }}>
    <input type="hidden" name="jobId" value={job.id} />
    <input type="hidden" name="revision" value={job.revision} />
    <input type="hidden" name="status" value={open ? "closed" : "open"} />
    <button className="button button-outline compact" disabled={change.pending}>{change.pending ? "Saving…" : open ? "Close opening" : "Reopen opening"}</button>
    {change.feedback}
  </form>;
}

export function RespondForm({ job, response, revision }: { job: Job; response: JobResponse | null; revision: string }) {
  const save = useMutation(respondToJob);
  const withdraw = useMutation(withdrawJobResponse);
  return <>
    {job.status === "open" && <form method="post" onSubmit={save.submit} className={styles.editor}>
      <input type="hidden" name="jobId" value={job.id} />
      <input type="hidden" name="revision" value={revision} />
      <label>Your introduction<textarea name="note" required minLength={10} maxLength={3000} defaultValue={response?.note} rows={4}
        placeholder="Tell the hiring team about your experience and what interests you in this role." /></label>
      <div><button className="button button-blue compact" disabled={save.pending || withdraw.pending}>{save.pending ? "Sending…" : response ? "Update response" : "Send response"}</button></div>
      {save.feedback}
    </form>}
    {response && <form method="post" className={styles.withdraw} onSubmit={event => {
      if (!window.confirm("Withdraw your response to this opening?")) { event.preventDefault(); return; }
      withdraw.submit(event);
    }}>
      <input type="hidden" name="jobId" value={job.id} />
      <input type="hidden" name="revision" value={revision} />
      <button className={styles.subtleButton} disabled={save.pending || withdraw.pending}>{withdraw.pending ? "Withdrawing…" : "Withdraw response"}</button>
      {withdraw.feedback}
    </form>}
  </>;
}

export function ReviewResponse({ jobId, response }: { jobId: string; response: JobResponse }) {
  const update = useMutation(reviewJobResponse);
  return <form method="post" onSubmit={update.submit} className={styles.editor}>
    <input type="hidden" name="jobId" value={jobId} />
    <input type="hidden" name="responseId" value={response.id} />
    <input type="hidden" name="revision" value={response.revision} />
    <label>Response status<select name="status" defaultValue={response.status}>
      <option value="submitted">Submitted</option><option value="reviewing">In review</option><option value="notSelected">Not selected</option>
    </select></label>
    <label>Private reply <small>(optional)</small><textarea rows={3} name="reply" defaultValue={response.reply} maxLength={2000}
      placeholder="Share next steps with this applicant." /></label>
    <div><button className="button button-outline compact" disabled={update.pending}>{update.pending ? "Saving…" : "Update status"}</button></div>
    {update.feedback}
  </form>;
}

export function PublicJobLink({ id, title }: { id: string; title: string }) {
  const [copied, setCopied] = useState(false);
  const [manual, setManual] = useState("");
  async function share() {
    const url = publicLink("/account/careers/" + id);
    if (navigator.share) {
      try { await navigator.share({ title, url }); return; }
      catch (error) { if (error instanceof Error && error.name === "AbortError") return; }
    }
    await copy();
  }
  async function copy() {
    const url = publicLink("/account/careers/" + id);
    try { await navigator.clipboard.writeText(url); setCopied(true); }
    catch { setManual(url); }
  }
  return <div className={styles.publicShare}>
    <div className={styles.actions}>
      <button type="button" className="button button-outline compact" onClick={share}><Share2 size={16} />Share job</button>
      <button type="button" className={styles.linkButton} onClick={copy}>{copied ? <Check size={16} /> : <Clipboard size={16} />}
        <span aria-live="polite">{copied ? "Link copied" : "Copy link"}</span>
      </button>
    </div>
    {manual && <label className={styles.copyFallback}>Public job link<input readOnly value={manual} onFocus={event => event.currentTarget.select()} /></label>}
  </div>;
}
