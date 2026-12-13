"use client";

import { useRef, useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { activateTent, manageTent, submitTentRequest } from "@/app/account/desk-tent/actions";
import { forgetDeskActivation, useDeskActivation } from "./desk-activation";
import styles from "./desk-tent.module.css";

type Result = { message?: string; error?: string };
function Feedback({ result }: { result: Result }) {
  if (result.error) return <p role="alert" className={styles.error}>{result.error}</p>;
  return result.message ? <p role="status" className={styles.ok}>{result.message}</p> : null;
}

export function DeskAddressForm() {
  const [result, setResult] = useState<Result>({});
  const [pending, start] = useTransition();
  const attempt = useRef<{ address: string; id: string } | null>(null);
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const data = new FormData(event.currentTarget);
    const address = JSON.stringify([...data.entries()]);
    if (attempt.current?.address !== address) attempt.current = { address, id: crypto.randomUUID() };
    data.set("clientId", attempt.current.id);
    setResult({});
    start(async () => {
      try {
        const next = await submitTentRequest(data);
        setResult(next);
        if (!next.error) attempt.current = null;
      } catch { setResult({ error: "Couldn’t confirm the request. Your address is here so you can try again." }); }
    });
  }
  return <form method="post" className={styles.addressForm} onSubmit={submit}>
    <fieldset disabled={pending}><legend>U.S. mailing address</legend>
      <label>Recipient name<input name="recipient" maxLength={100} autoComplete="shipping name" required /></label>
      <label>Dealership or business <small>(optional)</small><input name="dealership" maxLength={120} autoComplete="shipping organization" /></label>
      <label>Street address<input name="line1" maxLength={140} autoComplete="shipping address-line1" required /></label>
      <label>Suite, unit or apartment <small>(optional)</small><input name="line2" maxLength={140} autoComplete="shipping address-line2" /></label>
      <div className={styles.addressRow}>
        <label>City<input name="city" maxLength={100} autoComplete="shipping address-level2" required /></label>
        <label>State or territory<input name="state" autoComplete="shipping address-level1" autoCapitalize="characters" maxLength={2} pattern="[A-Za-z]{2}" title="Use a two-letter postal abbreviation" placeholder="NC" required /></label>
        <label>ZIP code<input name="zip" autoComplete="shipping postal-code" maxLength={10} pattern="[0-9]{5}(-[0-9]{4})?" title="Use a five-digit ZIP code or ZIP+4" required /></label>
      </div>
    </fieldset>
    <p className={styles.hint}>The fulfillment team uses this address to mail your kit.</p>
    <button type="submit" className="button button-blue" disabled={pending}>{pending ? "Requesting…" : "Request desk tent"}</button>
    <Feedback result={result} />
  </form>;
}

export function TentManagement({ operation, id, assigned }: { operation: "cancel" | "deactivate"; id: string; assigned?: boolean }) {
  const [result, setResult] = useState<Result>({});
  const [pending, start] = useTransition();
  const cancel = operation === "cancel";
  function run() {
    const question = !cancel ? `Deactivate the tent ending in ${id.slice(-6)} permanently? Its printed QR code will stop working.`
      : assigned ? "Cancel this request and deactivate the tent assigned to it?" : "Cancel this desk tent request?";
    if (pending || !window.confirm(question)) return;
    setResult({});
    start(async () => {
      try { setResult(await manageTent(operation, id)); }
      catch { setResult({ error: "Couldn’t confirm the change. Refresh to check the tent’s status." }); }
    });
  }
  return <div><button type="button" className={styles.secondary} disabled={pending} onClick={run}>
    {pending ? "Saving…" : cancel ? "Cancel request" : "Deactivate tent"}
  </button><Feedback result={result} /></div>;
}

export function TentClaimForm({ code }: { code: string }) {
  const input = useRef<HTMLInputElement>(null);
  useDeskActivation(code, input);
  const router = useRouter();
  const [result, setResult] = useState<Result>({});
  const [pending, start] = useTransition();
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const form = event.currentTarget;
    const secret = String(new FormData(form).get("secret") ?? "");
    setResult({});
    start(async () => {
      try {
        const next = await activateTent(code, secret);
        setResult(next);
        if (!next.error) { forgetDeskActivation(code); form.reset(); router.refresh(); }
      } catch { setResult({ error: "Couldn’t confirm activation. Scan your tent again to check, or retry." }); }
    });
  }
  return <form method="post" onSubmit={submit} className={styles.claimForm}>
    <label htmlFor="tent-secret">Activation code</label>
    <input ref={input} id="tent-secret" name="secret" type="text" autoComplete="off" autoCapitalize="characters" spellCheck={false}
      readOnly={pending} aria-describedby="tent-secret-hint" required maxLength={96} />
    <p id="tent-secret-hint" className={styles.hint}>Scan the QR on your private activation slip, or paste or type its code here.</p>
    <button type="submit" className="button button-blue" disabled={pending}>{pending ? "Activating…" : "Claim desk tent"}</button>
    <Feedback result={result} />
  </form>;
}
