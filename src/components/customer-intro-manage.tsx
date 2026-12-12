"use client";
import { useActionState, useRef } from "react";
import { changeIntroduction } from "@/app/account/customer-intros/actions";
import { introStatuses, type CustomerIntro, type IntroResult } from "@/lib/customer-intro-types";
import styles from "./customer-intros.module.css";

export function IntroManage({id, revision, status: current}: Pick<CustomerIntro, "id" | "revision" | "status">) {
  const [result, action, pending] = useActionState(changeIntroduction, {} as IntroResult);
  const remove = useRef<HTMLButtonElement>(null);
  return <div>
    <form action={action} className={styles.actions} onSubmit={e => {
      if ((e.nativeEvent as SubmitEvent).submitter === remove.current && !window.confirm("Delete this introduction and its contact details?")) e.preventDefault();
    }}>
      <input type="hidden" name="id" value={id}/><input type="hidden" name="revision" value={revision}/>
      {Object.entries(introStatuses).filter(([status]) => status !== current).map(([status, label]) =>
        <button className="button button-outline compact" disabled={pending} key={status} name="status" value={status}>
          {status === "new" ? "Mark new" : "Mark " + label.toLowerCase()}</button>)}
      <button ref={remove} className={styles.remove} disabled={pending} name="status" value="deleted">Delete introduction</button>
    </form>
    {result.error && <p role="alert" className={styles.error}>{result.error}</p>}
  </div>;
}
