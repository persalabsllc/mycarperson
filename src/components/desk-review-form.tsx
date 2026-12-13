"use client";
import { useActionState, useState } from "react";
import Link from "next/link";
import { submitDeskReviewAction } from "@/app/t/[code]/review/actions";
import type { DeskReviewResult } from "@/lib/desk-review-types";
import styles from "./reviews.module.css";

export function DeskReviewForm({code,nonce,emailAvailable}: {code:string;nonce:string;emailAvailable:boolean}) {
  const [method,setMethod] = useState(emailAvailable ? "email" : "code");
  const [values,setValues] = useState({name:"",rating:"",text:"",email:"",code:"",consent:false});
  const [result,action,pending] = useActionState(submitDeskReviewAction.bind(null,code),{} as DeskReviewResult);
  if (result.profilePath) return <div role="status"><h2>Review published</h2><Link href={result.profilePath}>View your review</Link></div>;
  if (result.sent) return <div role="status"><h2>Check your email</h2><p>Open the confirmation link within 24 hours to check your review and choose whether to publish it.</p></div>;
  return <form action={action} className={styles.writeForm}>
    <input type="hidden" name="nonce" value={nonce} />
    {emailAvailable ? <fieldset><legend>How would you like to confirm?</legend>
      <label className={styles.consent}><input type="radio" name="method" value="email" checked={method==="email"} onChange={()=>setMethod("email")}/>Use my email</label>
      <label className={styles.consent}><input type="radio" name="method" value="code" checked={method==="code"} onChange={()=>setMethod("code")}/>I have a review code</label>
    </fieldset> : <><input type="hidden" name="method" value="code"/><p>Ask the professional for your one-time review code. You can use it here within 24 hours.</p></>}
    <div className="form-field"><label htmlFor="desk-review-name">Your public display name</label>
      <input id="desk-review-name" name="name" autoComplete="nickname" required minLength={2} maxLength={65} value={values.name}
        onChange={e=>setValues({...values,name:e.target.value})}/></div>
    <div className="form-field"><label htmlFor="desk-review-rating">Rating</label>
      <select id="desk-review-rating" name="rating" required value={values.rating} onChange={e=>setValues({...values,rating:e.target.value})}>
        <option value="" disabled>Choose a rating</option>{[5,4,3,2,1].map(n=><option key={n} value={n}>{n} {n===1?"star":"stars"}</option>)}</select></div>
    <div className="form-field"><label htmlFor="desk-review-text">Your review</label>
      <textarea id="desk-review-text" name="text" required rows={5} minLength={10} maxLength={2000} value={values.text}
        onChange={e=>setValues({...values,text:e.target.value})}/><small>Leave out phone numbers, addresses and financial details.</small></div>
    {method==="email" ? <div className="form-field"><label htmlFor="desk-email">Private confirmation email</label>
      <input id="desk-email" name="email" type="email" autoComplete="email" required maxLength={254} value={values.email}
        onChange={e=>setValues({...values,email:e.target.value})}/><small>Only used for your confirmation. Your email stays off the profile.</small></div> :
      <div className="form-field"><label htmlFor="desk-code">One-time review code</label>
        <input id="desk-code" name="code" autoComplete="one-time-code" autoCapitalize="characters" spellCheck={false}
          required maxLength={24} placeholder="XXXXX-XXXXX" value={values.code} onChange={e=>setValues({...values,code:e.target.value})}/></div>}
    <label className={styles.consent}><input type="checkbox" name="consent" value="yes" required checked={values.consent}
      onChange={e=>setValues({...values,consent:e.target.checked})}/>This is my own experience. I agree to publish my display name, rating and review on this profile.</label>
    {result.error && <p className={styles.error} role="alert">{result.error}</p>}
    <button className="button button-blue" disabled={pending}>{pending?"Submitting…":method==="email"?"Email my confirmation link":"Publish my review"}</button>
  </form>;
}
