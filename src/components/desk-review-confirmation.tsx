"use client";
import Link from "next/link";
import { useActionState, useEffect, useState } from "react";
import { loadDeskReviewPreview,confirmDeskReviewAction } from "@/app/t/[code]/review/actions";
import type { DeskReviewPreview,DeskReviewResult } from "@/lib/desk-review-types";
import styles from "./reviews.module.css";

export function DeskReviewConfirmation({id}: {id:string}) {
  const [result,action,pending] = useActionState(confirmDeskReviewAction.bind(null,id),{} as DeskReviewResult);
  const [secret,setSecret] = useState(""), [draft,setDraft] = useState<DeskReviewPreview | null>();
  const [failed,setFailed] = useState(false);
  useEffect(()=>{
    let current = true;
    const token = window.location.hash.slice(1);
    setSecret(token);
    if (!/^[\w-]{43}$/.test(token)) {setDraft(null);return;}
    loadDeskReviewPreview(id,token).then(value=>{if(current)setDraft(value);},()=>{if(current)setFailed(true);});
    return ()=>{current=false;};
  },[id]);
  if(result.profilePath) return <div role="status"><h2>Review published</h2><Link href={result.profilePath}>View your review</Link></div>;
  if(failed) return <p role="alert">Couldn’t load the review. Refresh this page to try again.</p>;
  if(draft===undefined) return <p>Loading your private review…</p>;
  if(!draft) return <p role="alert">This confirmation link is unavailable, expired or already used. Open the complete link from your email.</p>;
  return <><p>Check the review you are about to publish on {draft.professional}’s profile.</p>
    <p><strong>{draft.name}</strong> · {draft.rating}/5 stars</p><p className={styles.reviewText}>{draft.text}</p>
    <form action={action}><input type="hidden" name="secret" value={secret}/>
      <button className="button button-blue" name="publish" value="yes" disabled={pending}>{pending?"Publishing…":"Publish my review"}</button>
      {result.error && <p role="alert" className={styles.error}>{result.error}</p>}
    </form></>;
}
