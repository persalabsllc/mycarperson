"use client";
import { useActionState, useState } from "react";
import { issueDeskCodeAction } from "@/app/t/[code]/review/actions";
import styles from "./reviews.module.css";

export function DeskReviewCodeIssuer({code}: {code:string}) {
  const [result,action,pending] = useActionState(issueDeskCodeAction.bind(null,code),{} as {raw?:string;error?:string;message?:string});
  const [copied,setCopied] = useState("");
  return <section className="studio-section"><h2>One-time review code</h2>
    <p>Hand a code to a visitor who wants to review their experience. Each visitor can use their own code once within 24 hours.</p>
    <form action={action} className={styles.moderatorButtons}>
      <button name="intent" value="issue" className="button button-dark compact" disabled={pending}>Create review code</button>
      <button name="intent" value="revoke" className="button button-outline compact" disabled={pending} onClick={e=>{if(!window.confirm("Revoke all unused review codes for this desk?"))e.preventDefault();}}>Revoke all unused codes</button>
    </form>
    {result.raw && <div className={styles.linkBox}><label htmlFor={"code-"+code}>Review code</label>
      <input id={"code-"+code} readOnly value={result.raw} onFocus={e=>e.currentTarget.select()}/>
      <button type="button" className="button button-outline compact" onClick={async()=>{
        try {await navigator.clipboard.writeText(result.raw!);setCopied(result.raw!);} catch {document.getElementById("code-"+code)?.focus();}
      }}>{copied===result.raw?"Copied":"Copy code"}</button></div>}
    {result.message && <p role="status">{result.message}</p>}
    {result.error && <p role="alert" className={styles.error}>{result.error}</p>}
  </section>;
}
