"use client";
import { useState } from "react";
import { Check, Copy, Share2, UserRoundPlus } from "lucide-react";
import { publicLink } from "@/lib/public-link";
import { Dialog } from "./dialog";
import styles from "./customer-intros.module.css";

export function IntroduceCustomer({handle, name}: {handle: string; name: string}) {
  const [url, setUrl] = useState("");
  const [message, setMessage] = useState("");
  const [copied, setCopied] = useState(false);
  const first = name.split(" ")[0];
  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setMessage("Introduction link copied.");
    } catch { setMessage("Select the link above to copy it."); }
  }
  async function share() {
    if (!navigator.share) { await copy(); return; }
    try { await navigator.share({title: "Meet " + name, url}); }
    catch (error) { if (!(error instanceof Error && error.name === "AbortError")) await copy(); }
  }
  return <Dialog title={"Introduce someone to " + first} trigger={<><UserRoundPlus size={16} />Introduce someone to {first}</>}
    buttonClass="button button-outline compact" onOpen={() => {
      setUrl(publicLink("/" + handle + "/intro")); setCopied(false); setMessage("");
    }}>
    <div className={styles.share}>
      <p>Send this link to someone you know. They can meet {name} and choose whether to ask for a call, text, or email.</p>
      <label>Introduction link<input readOnly value={url} onFocus={e => e.currentTarget.select()} /></label>
      <div className={styles.actions}>
        <button type="button" className="button button-blue compact" onClick={share}><Share2 size={16} />Share link</button>
        <button type="button" className="button button-outline compact" onClick={copy}>{copied ? <Check size={16}/> : <Copy size={16}/>}Copy link</button>
      </div>
      {message && <p role="status">{message}</p>}
    </div>
  </Dialog>;
}
