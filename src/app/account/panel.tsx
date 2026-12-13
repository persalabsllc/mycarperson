"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import type { SignedInAccount } from "@/lib/account-types";
import { accountAction, logout } from "./actions";
import styles from "./account.module.css";

type Mode = "register" | "login" | "recover";

const titles = {
  register: "Claim your profile",
  login: "Welcome back",
  recover: "Recover your account",
};

export function AccountPanel({ owner, mode, defaultHandle, returnTo }: { owner: SignedInAccount | null; mode: Mode; defaultHandle: string; returnTo: string | null }) {
  const [result, action, pending] = useActionState(accountAction, {});
  const [handle, setHandle] = useState(defaultHandle);
  function accountLink(nextMode: Mode) {
    const query = new URLSearchParams({ mode: nextMode });
    if (returnTo) query.set("returnTo", returnTo);
    if (defaultHandle) query.set("handle", defaultHandle);
    return "/account?" + query.toString();
  }
  if (result.closed) {
    return (
      <section className={styles.panel} aria-live="polite">
        <h1>Account closed</h1>
        <p className={styles.description}>Your public profile, reviews, and invitations have been removed. Your old handle is retired.</p>
        <Link href="/" className="button button-blue full">Return to the directory</Link>
      </section>
    );
  }
  if (result.recoveryCode) {
    const destination = result.continueTo ?? "/studio";
    const label = destination === "/studio" ? "I’ve saved it. Open my studio"
      : destination.startsWith("/t/") ? "I’ve saved it. Continue to my desk tent"
      : destination.startsWith("/invite/") ? "I’ve saved it. Review my invitation"
      : destination === "/account/feed" ? "I’ve saved it. Open Across the Lot" : "I’ve saved it. Continue";
    return (
      <section className={styles.panel} aria-live="polite">
        <h1>Save your recovery code</h1>
        <p className={styles.description}>Store this one-time code with your password for <strong>@{result.handle}</strong>. You’ll need it if you forget your password.</p>
        <code className={styles.code}>{result.recoveryCode}</code>
        <Link className="button button-blue full" href={destination}>{label}</Link>
      </section>
    );
  }
  if (owner) {
    return (
      <section className={styles.panel}>
        <h1>Your account</h1>
        <p className={styles.description}>You’re signed in as <strong>@{owner.handle}</strong>.</p>
        {returnTo?.startsWith("/t/") && <Link className="button button-blue full" href={returnTo}>Continue to my desk tent</Link>}
        {returnTo?.startsWith("/invite/") && <Link className="button button-blue full" href={returnTo}>Review my invitation</Link>}
        <Link className={returnTo?.startsWith("/invite/") ? "button button-outline full" : "button button-blue full"} href="/studio">Open my profile studio</Link>
        <div className={styles.links}><Link href="/account/desk-tent">My desk tent</Link></div>
        <details className={styles.security} open={result.form === "rotate" || undefined}>
          <summary>Replace recovery code</summary>
          <form action={action}>
            <input type="hidden" name="mode" value="rotate" />
            <PasswordField login inputId="rotate-password" />
            {result.form === "rotate" && <p className="notice error" role="alert">{result.error}</p>}
            <button className="button button-outline" disabled={pending}>Generate new code</button>
          </form>
        </details>
        <details className={styles.security} open={result.form === "close" || undefined}>
          <summary>Close account</summary>
          <p className={styles.description}>Closing your account permanently removes your profile, its reviews and invitations, your recommendations, jobs, responses, introductions, network posts, comments, and your message history for both participants. Your QR code will stop opening a profile, and the handle cannot be claimed again.</p>
          <form action={action}>
            <input type="hidden" name="mode" value="close" />
            <div className="form-field">
              <label htmlFor="close-handle">Type {owner.handle} to confirm</label>
              <input id="close-handle" name="confirmation" autoComplete="off" autoCapitalize="none" spellCheck={false} maxLength={50} required />
            </div>
            <PasswordField login inputId="close-password" />
            {result.form === "close" && <p className="notice error" role="alert">{result.error}</p>}
            <button className="button button-outline" disabled={pending}>Permanently close account</button>
          </form>
        </details>
        <form action={logout} className={styles.links}><button className={styles.linkButton}>Sign out</button><Link href="/privacy">Privacy</Link></form>
      </section>
    );
  }
  const register = mode === "register";
  const recover = mode === "recover";
  return (
    <section className={styles.panel}>
      <h1>{titles[mode]}</h1>
      <p className={styles.description}>{register ? "Choose the handle that customers will use to find you, even when you change dealerships." : recover ? "Use your saved recovery code to set a new password." : returnTo?.startsWith("/t/") ? "Sign in to claim the desk tent you scanned." : returnTo === "/studio" ? "Sign in to return to your profile studio." : returnTo?.startsWith("/invite/") ? "Sign in to respond to your colleague’s invitation." : returnTo?.startsWith("/account/") ? "Sign in to return to your member area." : returnTo ? "Sign in to return to this professional’s profile." : "Sign in to your MyCarPerson account."}</p>
      <form action={action}>
        <input type="hidden" name="mode" value={mode} />
        {returnTo && <input type="hidden" name="returnTo" value={returnTo} />}
        <div className="form-field">
          <label htmlFor="account-handle">Profile handle</label>
          <input id="account-handle" name="handle" value={handle} onChange={(e) => setHandle(e.target.value)} autoComplete="username" autoCapitalize="none" spellCheck={false} minLength={3} maxLength={50} placeholder="your-name" required />
          {register && <small>This becomes your permanent profile address.</small>}
        </div>
        {register && handle.trim().toLowerCase() === "kyle" && <div className="form-field">
          <label htmlFor="claim-code">Private claim code</label>
          <input id="claim-code" name="claimCode" type="password" autoComplete="off" spellCheck={false} maxLength={128} required />
        </div>}
        {recover && <div className="form-field">
          <label htmlFor="recovery-code">One-time recovery code</label>
          <input id="recovery-code" name="recoveryCode" autoComplete="off" spellCheck={false} maxLength={128} required />
        </div>}
        <PasswordField login={mode === "login"} reset={recover} />
        {result.error && <p className="notice error" role="alert">{result.error}</p>}
        <button type="submit" className="button button-blue full" disabled={pending}>{pending ? "Please wait…" : register ? "Claim my handle" : recover ? "Reset password" : "Sign in"}</button>
      </form>
      <div className={styles.links}>
        {mode !== "register" && <Link href={accountLink("register")}>Claim a profile</Link>}
        {mode !== "login" && <Link href={accountLink("login")}>Sign in</Link>}
        {mode !== "recover" && <Link href={accountLink("recover")}>Forgot password?</Link>}
        <Link href="/privacy">Privacy</Link>
      </div>
    </section>
  );
}

function PasswordField({ login, reset = false, inputId = "account-password" }: { login: boolean; reset?: boolean; inputId?: string }) {
  return <div className="form-field">
    <label htmlFor={inputId}>{reset ? "New password" : "Password"}</label>
    <input id={inputId} type="password" name="password" autoComplete={login ? "current-password" : "new-password"} minLength={login ? 1 : 15} maxLength={128} required />
    {!login && <small>Use at least 15 characters. A few words work well.</small>}
  </div>;
}
