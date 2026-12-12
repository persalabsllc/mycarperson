"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { publicLink } from "@/lib/public-link";
import styles from "./network.module.css";

export function InviteColleague() {
  const [copied, setCopied] = useState(false);
  const [manual, setManual] = useState("");
  async function copy() {
    const url = publicLink("/account?mode=register");
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      setManual(url);
    }
  }
  return <div className={styles.invite}>
    <div><h2>Invite a colleague</h2><p>Share the sign-up link with someone in the business.</p></div>
    <button type="button" className="button button-outline compact" onClick={copy}>
      {copied ? <Check size={15} /> : <Copy size={15} />} {copied ? "Link copied" : "Copy sign-up link"}
    </button>
    {manual && <input className={styles.shareUrl} type="text" aria-label="Sign-up link to share" readOnly value={manual}
      onFocus={event => event.currentTarget.select()} />}
    <span className="sr-only" role="status">{copied ? "Sign-up link copied." : ""}</span>
  </div>;
}
