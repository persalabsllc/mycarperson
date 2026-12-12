"use client";

import { useRef, useState } from "react";
import { postComment } from "@/app/account/feed/comment-actions";
import type { CommentSource } from "@/lib/comment-types";
import s from "@/components/activity-inbox.module.css";

export function ActivityReply({source,itemId,parentId}:{source:CommentSource;itemId:string;parentId:string}) {
  const [draft,setDraft] = useState("");
  const [pending,setPending] = useState(false);
  const [status,setStatus] = useState("");
  const token = useRef("");
  return <form className={s.reply} onSubmit={async event => {
    event.preventDefault();
    if (pending || !draft.trim()) return;
    token.current ||= crypto.randomUUID();
    setPending(true); setStatus("");
    try {
      const result = await postComment(source,itemId,parentId,draft,token.current);
      setStatus(result.message ?? result.error ?? "Please try again.");
      if (result.message) {setDraft(""); token.current="";}
    } catch {setStatus("Couldn’t confirm your reply. Try again.");}
    finally {setPending(false);}
  }}>
    <label htmlFor="activity-reply">Reply in this thread</label>
    <textarea id="activity-reply" maxLength={800} value={draft} disabled={pending}
      onChange={event=>{setDraft(event.target.value);token.current="";}}/>
    <button className="button button-blue compact" disabled={pending || !draft.trim()}>{pending ? "Sending…" : "Post reply"}</button>
    {status && <p role="status">{status}</p>}
  </form>;
}
