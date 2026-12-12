"use client";

import { useActionState } from "react";
import { handleReferral } from "@/app/account/careers/referrals/actions";
import type { ReferralResult } from "@/app/account/careers/referrals/actions";
import type { ReferralDecision } from "@/lib/job-referrals";
import s from "./recommendations.module.css";

function Notice({ result }: { result: ReferralResult }) {
  return <span role="status" className={result.ok ? s.success : s.error}>{result.message}</span>;
}

export function SuggestColleague({ jobId, people }: { jobId: string; people: { id: string; name: string; workplace: string }[] }) {
  const [result, action, pending] = useActionState(handleReferral, {});
  return <form action={action} className={s.form}>
    <input type="hidden" name="jobId" value={jobId} />
    <input type="hidden" name="action" value="suggest" />
    <label className="form-field">Colleague
      <select name="candidate" required defaultValue=""><option value="" disabled>Choose a connection</option>
        {people.map(person => <option value={person.id} key={person.id}>{person.name}{person.workplace && " · " + person.workplace}</option>)}</select>
    </label>
    <label className="form-field">Why you recommend them (optional)
      <textarea rows={2} name="note" maxLength={800} />
    </label>
    <button className="button button-blue compact" disabled={pending}>Recommend colleague</button>
    <Notice result={result} />
  </form>;
}

export function ReferralControls({ id, revision, actions }: { id: string; revision: string; actions: ReferralDecision[] }) {
  const [result, submit, pending] = useActionState(handleReferral, {});
  const labels = { accept: "Accept introduction", decline: "Decline", cancel: "Cancel suggestion", withdraw: "Withdraw introduction" };
  return <form action={submit} className={s.form}>
    <input type="hidden" name="id" value={id} /><input type="hidden" name="revision" value={revision} />
    {actions.includes("accept") && <label className="form-field">Note to the hiring member (optional)
      <textarea name="note" rows={2} maxLength={800} />
    </label>}
    <div className={s.actions}>{actions.map(a => <button key={a} name="action" value={a} disabled={pending}
      className={a === "accept" ? "button button-blue compact" : "button button-outline compact"}>{labels[a]}</button>)}</div>
    <Notice result={result} />
  </form>;
}
