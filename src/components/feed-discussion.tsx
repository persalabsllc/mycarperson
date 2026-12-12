"use client";

import Link from "next/link";
import { ChevronDown, MessageCircle, Reply } from "lucide-react";
import { useEffect, useEffectEvent, useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { loadComments, postComment, removeComment } from "@/app/account/feed/comment-actions";
import { maxCommentLength, type CommentPage, type CommentSource, type FeedComment } from "@/lib/comment-types";
import { MessageTime } from "./message-activity";
import styles from "./feed-discussion.module.css";

type Draft = { text: string; token?: string };
type Discussion = { source: CommentSource; itemId: string; drafts: Map<string, Draft>;
  inaccessible: (message: string) => void; markActivity: (active: boolean) => void };
type Result = Awaited<ReturnType<typeof loadComments>>;
type BranchProps = {
  thread: Discussion;
  parent?: FeedComment;
  reloadParent?: () => void;
  updateCount?: (page: CommentPage, delta: number) => void;
};

function Branch({ thread, parent, reloadParent, updateCount }: BranchProps) {
  const parentId = parent?.id ?? null;
  const draftKey = parentId ?? "root";
  const fieldId = useId();
  const [body, setBody] = useState(() => thread.drafts.get(draftKey)?.text ?? "");
  const [page, setPage] = useState<CommentPage | null>(null);
  const [pending, setPending] = useState("load");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [reload, setReload] = useState(0);
  useEffect(() => {
    if (!parentId && page) thread.markActivity(page.items.length > 0);
  }, [parentId, page, thread.markActivity]);

  function apply(result: Result, append = false) {
    if (result.unavailable === "thread") {
      setPage(null);
      thread.inaccessible(result.error ?? "This discussion is no longer available.");
    } else if (result.unavailable === "parent" && reloadParent) {
      setPage(null);
      reloadParent();
    }
    else if (result.page) {
      const next = result.page;
      setPage(previous => {
        if (!append || !previous) return next;
        const known = new Set(previous.items.map(item => item.id));
        return { items: [...previous.items, ...next.items.filter(item => !known.has(item.id))], nextCursor: next.nextCursor };
      });
      setMessage(result.message ?? "");
    }
    setError(result.error ?? "");
    setPending("");
  }

  const receive = useEffectEvent(apply);
  useEffect(() => {
    let active = true;
    setPending("load");
    loadComments(thread.source, thread.itemId, parentId).then(result => {
      if (active) receive(result);
    }).catch(() => {
      if (active) receive({ error: "Couldn’t load the discussion. Try again." });
    });
    return () => { active = false; };
  }, [thread.source, thread.itemId, parentId, reload]);

  async function more() {
    if (pending || !page?.nextCursor) return;
    setPending("more"); setError("");
    try { apply(await loadComments(thread.source, thread.itemId, parentId, page.nextCursor), true); }
    catch { apply({ error: "Couldn’t load more. Try again." }); }
  }

  async function post(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || !body.trim()) return;
    const token = thread.drafts.get(draftKey)?.token ?? crypto.randomUUID();
    thread.drafts.set(draftKey, { text: body, token });
    setPending("post"); setError(""); setMessage("");
    try {
      const result = await postComment(thread.source, thread.itemId, parentId, body, token);
      if (result.page) {
        if (thread.drafts.get(draftKey)?.token === token) thread.drafts.set(draftKey, { text: "", token });
        setBody("");
        updateCount?.(result.page, 1);
      }
      apply(result);
    } catch {
      apply({ error: "Couldn’t confirm your post. Your draft is here so you can try again." });
    }
  }

  async function remove(id: string) {
    if (pending || !window.confirm(parent ? "Remove your reply?" : "Remove your comment?")) return;
    setPending(id); setError(""); setMessage("");
    try {
      const result = await removeComment(thread.source, thread.itemId, parentId, id);
      if (result.page) updateCount?.(result.page, -1);
      apply(result);
    } catch { apply({ error: "Couldn’t confirm removal. Reopen the discussion to check." }); }
  }

  function countReplies(id: string, replies: CommentPage, delta: number) {
    setPage(previous => previous && ({
      ...previous, items: previous.items.flatMap(comment => {
        if (comment.id !== id) return [comment];
        const replyCount = replies.nextCursor
          ? Math.max(replies.items.length + 1, comment.replyCount + delta) : replies.items.length;
        return comment.deleted && replyCount === 0 ? [] : [{ ...comment, replyCount }];
      }),
    }));
  }

  return <div className={parent ? styles.replies : undefined}>
    {page && !parent?.deleted && <form onSubmit={post} className={styles.editor}>
      <label htmlFor={fieldId}>{parent ? `Reply to ${parent.author?.name ?? "this comment"}` : "Write a comment"}</label>
      <textarea id={fieldId} rows={2} name="text" required maxLength={maxCommentLength} value={body} readOnly={pending === "post"}
        onChange={event => {
          const text = event.target.value;
          setBody(text);
          if (text) thread.drafts.set(draftKey, { text }); else thread.drafts.delete(draftKey);
        }} />
      <button className="button button-blue compact" disabled={Boolean(pending) || !body.trim()}>
        {pending === "post" ? "Posting…" : parent ? "Post reply" : "Post comment"}
      </button>
    </form>}
    {error && <p role="alert" className={styles.error}>{error}
      {!page && !pending && <button type="button" className={styles.inline} onClick={() => setReload(value => value + 1)}>Retry</button>}
    </p>}
    {pending === "load" && <p role="status" className={styles.hint}>Loading {parent ? "replies" : "comments"}…</p>}
    {message && <p role="status" className={styles.hint}>{message}</p>}
    {page && (page.items.length > 0 ? <ul className={styles.list} aria-label={parent ? "Replies" : "Comments"}>
      {page.items.map(comment => <CommentRow key={comment.id} comment={comment} thread={thread}
        topLevel={!parent} remove={remove} pending={Boolean(pending)} reloadParent={() => setReload(n => n + 1)}
        updateCount={(replies, delta) => countReplies(comment.id, replies, delta)} />)}
    </ul> : !parent && <p className={styles.hint}>No comments yet.</p>)}
    {page?.nextCursor && <button type="button" className={styles.inline} disabled={Boolean(pending)} onClick={more}>
      {pending === "more" ? "Loading…" : parent ? "More replies" : "More comments"}
    </button>}
  </div>;
}

type RowProps = { comment: FeedComment; topLevel: boolean; thread: Discussion; pending: boolean;
  remove: (id: string) => void; reloadParent: () => void; updateCount: (page: CommentPage, delta: number) => void };

function CommentRow({ comment, topLevel, thread, pending, remove, reloadParent, updateCount }: RowProps) {
  const [open, setOpen] = useState(false);
  const repliesId = useId();
  const author = comment.author;
  return <li className={styles.row}>
    {comment.deleted ? <p className={styles.hint}>Comment removed</p> : <>
      <div className={styles.byline}>
        {author && <Link href={`/${author.handle}`}>{author.name}</Link>}
        <MessageTime value={comment.createdAt} />
      </div>
      <p className={styles.text}>{comment.text}</p>
    </>}
    <div className={styles.tools}>
      {topLevel && !open && !comment.deleted && <button type="button" className={styles.inline} aria-controls={repliesId} aria-expanded={open} onClick={() => setOpen(true)}>
        <Reply size={14} aria-hidden="true" /> Reply
      </button>}
      {topLevel && (open || comment.replyCount > 0) && <button type="button" className={styles.inline} aria-controls={repliesId} aria-expanded={open} onClick={() => setOpen(!open)}>
        {open ? "Hide replies" : `View ${comment.replyCount} ${comment.replyCount === 1 ? "reply" : "replies"}`}
      </button>}
      {comment.mine && !comment.deleted && <button type="button" className={styles.remove} disabled={pending} onClick={() => remove(comment.id)}>
        {topLevel ? "Remove comment" : "Remove reply"}
      </button>}
    </div>
    {open && <div id={repliesId}><Branch thread={thread} parent={comment} reloadParent={reloadParent} updateCount={updateCount} /></div>}
  </li>;
}

export function FeedDiscussion({ source, itemId, shared, hasComments }: { source: CommentSource; itemId: string; shared: boolean; hasComments: boolean }) {
  const [open, setOpen] = useState(false);
  const [notice, setNotice] = useState("");
  const [hasActivity, setHasActivity] = useState(hasComments);
  useEffect(() => setHasActivity(hasComments), [hasComments]);
  const drafts = useRef(new Map<string, Draft>());
  const regionId = useId();
  const router = useRouter();
  function inaccessible(message: string) {
    drafts.current.clear();
    setOpen(false);
    setNotice(message);
    router.refresh();
  }
  return <div className={styles.discussion}>
    <button type="button" className={styles.toggle} aria-expanded={open} aria-controls={regionId}
      onClick={() => { setOpen(!open); setNotice(""); }}>
      <MessageCircle size={16} aria-hidden="true" /> {open ? "Hide comments" : hasActivity ? "View comments" : "Comment"}
      <ChevronDown size={14} aria-hidden="true" className={open ? styles.up : undefined} />
    </button>
    {notice && <p role="alert" className={styles.error}>{notice}</p>}
    {open && <section id={regionId} aria-label={shared ? "Comments on this share" : "Comments on this post"}>
      <p className={styles.audience}>{shared ? "Comments on this share are visible to people who can see the share." : "Comments are visible to people who can see this post."}</p>
      <Branch thread={{ source, itemId, drafts: drafts.current, inaccessible, markActivity: setHasActivity }} />
    </section>}
  </div>;
}
