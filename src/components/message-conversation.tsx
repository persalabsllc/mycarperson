"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useActionState, useEffect, useRef, useState } from "react";
import { Send } from "lucide-react";
import { markMessagesRead, sendMessage } from "@/app/account/messages/actions";
import { maxMessageLength, type MessageResult, type MessageThread } from "@/lib/message-types";
import { MessageTime, RefreshMessages } from "./message-activity";
import styles from "./messages.module.css";

export function Conversation({ thread, olderPage }: { thread: MessageThread; olderPage: boolean }) {
  const router = useRouter();
  const { handle, name } = thread.peer;
  const path = `/account/messages/${handle}`;
  const [text, setText] = useState("");
  const attempt = useRef<{ text: string; id: string } | null>(null);
  const pane = useRef<HTMLDivElement>(null);
  const followLatest = useRef(true);
  const latest = thread.messages.at(-1)?.id;
  const latestUnread = thread.messages.filter(message => !message.mine && !message.read).at(-1)?.id;
  const read = useRef("");

  useEffect(() => {
    if (pane.current && followLatest.current && !olderPage) {
      pane.current.scrollTop = pane.current.scrollHeight;
    }
  }, [latest, olderPage]);

  useEffect(() => {
    if (!latestUnread) return;
    const log = pane.current;
    if (!log) return;
    let timer: number;
    function scheduleRead() {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        if (!log || document.visibilityState !== "visible") return;
        const area = log.getBoundingClientRect();
        const top = Math.max(0, area.top);
        const bottom = Math.min(window.innerHeight, area.bottom);
        if (top >= bottom) return;
        let throughId: string | undefined;
        for (const item of log.querySelectorAll<HTMLElement>("[data-unread]")) {
          const bounds = item.getBoundingClientRect();
          if (bounds.top < bottom && bounds.bottom > top) throughId = item.dataset.unread;
        }
        if (!throughId || (read.current && BigInt(read.current) >= BigInt(throughId))) return;
        const id = throughId;
        read.current = id;
        void markMessagesRead(handle, thread.revision, id).catch(() => {
          if (read.current === id) read.current = "";
        });
      }, 120);
    }
    scheduleRead();
    log.addEventListener("scroll", scheduleRead, { passive: true });
    window.addEventListener("scroll", scheduleRead, { passive: true });
    document.addEventListener("visibilitychange", scheduleRead);
    const retry = window.setInterval(scheduleRead, 15000);
    return () => {
      window.clearInterval(retry);
      window.clearTimeout(timer);
      log.removeEventListener("scroll", scheduleRead);
      window.removeEventListener("scroll", scheduleRead);
      document.removeEventListener("visibilitychange", scheduleRead);
    };
  }, [handle, thread.revision, latestUnread]);

  const [result, submit, pending] = useActionState(async (_previous: MessageResult, form: FormData) => {
    const body = String(form.get("text") ?? "").trim();
    if (!body || body.length > maxMessageLength) return { error: "Enter a message within the character limit." };
    if (!attempt.current || attempt.current.text !== body) {
      attempt.current = { text: body, id: crypto.randomUUID() };
    }
    form.set("handle", handle);
    form.set("revision", thread.revision);
    form.set("clientId", attempt.current.id);
    form.set("text", body);
    try {
      const sent = await sendMessage({}, form);
      if (sent.sentId) {
        setText("");
        attempt.current = null;
        followLatest.current = true;
        if (olderPage) router.replace(path);
        else router.refresh();
      }
      return sent;
    } catch {
      return { error: "We couldn’t confirm delivery. Retry to check this message." };
    }
  }, {} as MessageResult);

  return <>
    <RefreshMessages />
    <div className={styles.thread}>
      {(olderPage || thread.olderCursor) && <nav className={styles.paging} aria-label="Message history">
        {thread.olderCursor && <Link className="text-link" href={path + "?before=" + thread.olderCursor} scroll={false}>Earlier messages</Link>}
        {olderPage && <Link className="text-link" href={path} scroll={false}>Latest messages</Link>}
      </nav>}
      <div className={styles.log} ref={pane} role="region" aria-label={`Messages with ${name}`} tabIndex={0}
        onScroll={event => {
          const el = event.currentTarget;
          followLatest.current = el.scrollHeight - el.scrollTop - el.clientHeight < 70;
        }}>
        {thread.messages.length === 0 ? (
          <p className={styles.firstMessage}>{olderPage ? "No earlier messages." : `Send your first message to ${name}.`}</p>
        ) : <ol className={styles.messages}>
          {thread.messages.map(message => <li key={message.id} className={message.mine ? styles.mine : styles.theirs}
            data-unread={!message.mine && !message.read ? message.id : undefined}>
            <span className="sr-only">{message.mine ? "You" : name}</span>
            <p>{message.text}</p>
            <MessageTime value={message.sentAt} />
          </li>)}
        </ol>}
      </div>
      <form action={submit} className={styles.composer}>
        <label htmlFor="dm-text">Message</label>
        <textarea id="dm-text" name="text" rows={3} maxLength={maxMessageLength} required
          value={text} readOnly={pending} onChange={event => setText(event.target.value)}
          placeholder={`Write to ${name}`} />
        <div className={styles.sendControls}>
          <span className={styles.counter}>{text.length.toLocaleString()} / {maxMessageLength.toLocaleString()}</span>
          <button type="submit" className="button button-blue compact" disabled={pending || !text.trim()}>
            <Send size={16} aria-hidden="true" />{pending ? "Sending…" : "Send message"}
          </button>
        </div>
        {result.error && <p className={styles.error} role="alert">{result.error}</p>}
        <span className="sr-only" role="status">{result.sentId ? "Message sent." : ""}</span>
      </form>
    </div>
  </>;
}
