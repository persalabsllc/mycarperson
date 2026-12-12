"use client";
import { useActionState, useState } from "react";
import Link from "next/link";
import { CheckCircle2 } from "lucide-react";
import { sendIntroduction } from "@/app/[slug]/intro/actions";
import { contactMethods, type IntroFields, type IntroResult } from "@/lib/customer-intro-types";
import styles from "./customer-intros.module.css";

export function CustomerIntroForm({handle, name, clientId}: {handle: string; name: string; clientId: string}) {
  const [result, action, pending] = useActionState(sendIntroduction, {} as IntroResult);
  const [values, setValues] = useState<IntroFields>({name: "", method: "email", contact: "", need: ""});
  const [consent, setConsent] = useState(false);
  if (result.sent) return <div className={styles.success} role="status">
    <CheckCircle2 size={24} /><h2>Your introduction was sent</h2><p>{name} can follow up using the contact details you shared.</p>
    <Link href={"/" + handle}>View {name}’s profile</Link>
  </div>;
  const email = values.method === "email";
  return <form action={action} className={styles.form}>
    <input type="hidden" name="handle" value={handle} /><input type="hidden" name="clientId" value={clientId} />
    <label>Your name<input name="name" autoComplete="name" required maxLength={80} value={values.name}
      onChange={e => setValues({...values, name: e.target.value})} /></label>
    <label>How may {name.split(" ")[0]} contact you?<select name="method" value={values.method} onChange={e => {
      setValues({...values, method: e.target.value as IntroFields["method"], contact: ""}); setConsent(false);
    }}>{Object.entries(contactMethods).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
    <label>{email ? "Email address" : "Phone number"}<input type={email ? "email" : "tel"} name="contact" autoComplete={email ? "email" : "tel"}
      required maxLength={email ? 254 : 30} value={values.contact} onChange={e => setValues({...values, contact: e.target.value})} /></label>
    <label>What do you need help with?<textarea name="need" required minLength={5} maxLength={800} rows={4}
      placeholder="For example, I’d like help finding a used truck." value={values.need} onChange={e => setValues({...values, need: e.target.value})} /></label>
    <p className={styles.hint}>Leave out account numbers, credit details and other sensitive information.</p>
    <label className={styles.consent}><input type="checkbox" name="consent" value="yes" checked={consent} required
      onChange={e => setConsent(e.target.checked)} />I give {name} permission to contact me by {contactMethods[values.method].toLowerCase()} about this request.</label>
    {result.error && <p role="alert" className={styles.error}>{result.error}</p>}
    <button className="button button-blue" disabled={pending}>{pending ? "Sending…" : "Send introduction"}</button>
  </form>;
}
