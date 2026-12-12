"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useRef, useState, useTransition, type FormEvent, type ReactNode } from "react";
import { Paperclip, Repeat2, Send, X } from "lucide-react";
import { roomShareChoices, updateRoom } from "@/app/account/break-rooms/actions";
import { roomFileLimit, roomMessageLimit } from "@/lib/break-room-types";
import { prepareFeedPhotoFile } from "./prepare-feed-photo";
import styles from "./break-rooms.module.css";

type Result = Awaited<ReturnType<typeof updateRoom>>;
type Room = { id: string; name: string };
type ShareKind = "job" | "post";
type Choice = { id: string; kind: ShareKind; label: string };
function useRoomWrite() {
  const [result, setResult] = useState<Result>({});
  const [pending, start] = useTransition();
  const router = useRouter();
  const attempt = useRef<{ key: string; id: string } | null>(null);
  function submit(form: FormData, key: string, saved?: () => void) {
    if (pending) return;
    if (attempt.current?.key !== key) attempt.current = { key, id: crypto.randomUUID() };
    form.set("clientId", attempt.current.id);
    setResult({});
    start(async () => {
      try {
        const next = await updateRoom(form);
        setResult(next);
        if (!next.error) {
          saved?.();
          attempt.current = null;
          if (next.redirect) router.push(next.redirect);
        }
      } catch { setResult({ error: "Couldn’t confirm the change. Your draft is here to retry." }); }
    });
  }
  return { pending, result, submit };
}
function Feedback({ result }: { result: Result }) {
  if (result.error) return <p role="alert" className={styles.error}>{result.error}</p>;
  return result.message ? <p role="status" className={styles.ok}>{result.message}</p> : null;
}

type ControlProps = {
  operation: "create" | "invite" | "accept" | "decline" | "cancel" | "remove" | "leave";
  roomId?: string; inviteId?: string; handle?: string; children?: ReactNode;
  label: string; confirm?: string; primary?: boolean;
};
export function RoomControl({ operation, roomId, inviteId, handle, children, label, confirm, primary }: ControlProps) {
  const write = useRoomWrite();
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (confirm && !window.confirm(confirm)) return;
    const element = event.currentTarget;
    const data = new FormData(element);
    data.set("operation", operation);
    if (roomId) data.set("roomId", roomId);
    if (inviteId) data.set("inviteId", inviteId);
    if (handle) data.set("handle", handle);
    write.submit(data, String(data.get("name") ?? data.get("handle") ?? operation), () => element.reset());
  }
  return <form method="post" onSubmit={submit} className={styles.control}>
    {children}
    <button type="submit" className={primary ? "button button-blue compact" : styles.quiet} disabled={write.pending}>
      {write.pending ? "Saving…" : label}
    </button>
    <Feedback result={write.result} />
  </form>;
}

function ShareForm({ rooms, target, roomId, choices }: { rooms?: Room[]; target?: { id: string; kind: ShareKind }; roomId?: string; choices?: Choice[] }) {
  const write = useRoomWrite();
  const field = useId();
  const [sharedId, setSharedId] = useState("");
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const destination = roomId || String(data.get("roomId") || "");
    const choice = target ?? choices?.find(o => o.kind + ":" + o.id === data.get("choice"));
    if (!choice || !destination) return;
    data.set("operation", "share"); data.set("roomId", destination);
    data.set("kind", choice.kind); data.set("targetId", choice.id);
    write.submit(data, [destination, choice.kind, choice.id].join(":"), () => setSharedId(destination));
  }
  return <form method="post" className={styles.shareForm} onSubmit={submit}>
    <label htmlFor={field}>{roomId ? "Choose a post or opening" : "Choose a room"}</label>
    <select id={field} name={roomId ? "choice" : "roomId"} defaultValue="" required>
      <option value="" disabled>{roomId ? "Select something to share" : "Select a Break Room"}</option>
      {rooms?.map(room => <option value={room.id} key={room.id}>{room.name}</option>)}
      {choices?.map(choice => <option value={choice.kind + ":" + choice.id} key={choice.kind + ":" + choice.id}>
        {choice.kind === "job" ? "Opening" : "Update"} · {choice.label}
      </option>)}
    </select>
    <p className={styles.hint}>Private posts keep their original audience when shared to a room.</p>
    <button className="button button-blue compact" type="submit" disabled={write.pending}>{write.pending ? "Sharing…" : "Share to room"}</button>
    <Feedback result={write.result} />
    {sharedId && !roomId && <Link className="text-link" href={"/account/break-rooms/" + sharedId}>Open room</Link>}
  </form>;
}
export function ShareInRoom({ rooms, kind, id }: { rooms: Room[]; kind: ShareKind; id: string }) {
  if (!rooms.length) return null;
  return <details className={styles.share}>
    <summary><Repeat2 size={16} aria-hidden="true" /> Share to Break Room</summary>
    <ShareForm rooms={rooms} target={{ kind, id }} />
  </details>;
}

export function RoomSharePicker({ roomId }: { roomId: string }) {
  const [open, setOpen] = useState(false);
  const [choices, setChoices] = useState<Choice[] | null>(null);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const panel = useId();
  function load() {
    setError(""); setChoices(null);
    start(async () => {
      try {
        const next = await roomShareChoices(roomId);
        setChoices(next.choices); setError(next.error || "");
      } catch { setError("Couldn’t load recent posts and openings. Try again."); }
    });
  }
  return <div className={styles.picker}>
    <button type="button" aria-expanded={open} aria-controls={panel} className={styles.quiet}
      onClick={() => { if (!open) load(); setOpen(!open); }}><Repeat2 size={16} /> Share a post or opening</button>
    {open && <div id={panel}>
      {pending && <p role="status" className={styles.hint}>Loading recent posts and openings…</p>}
      {error && <p role="alert" className={styles.error}>{error} <button type="button" onClick={load} className={styles.quiet}>Retry</button></p>}
      {choices?.length ? <ShareForm roomId={roomId} choices={choices} /> : choices && !error && <p className={styles.hint}>No recent posts or openings to share.</p>}
      <div className={styles.links}><Link href="/account/feed">Browse network posts</Link><Link href="/account/careers">Browse openings</Link></div>
    </div>}
  </div>;
}

export function RoomComposer({ roomId }: { roomId: string }) {
  const field = useId();
  const [text, setText] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [token, setToken] = useState("");
  const [preparing, setPreparing] = useState(false);
  const [error, setError] = useState("");
  const write = useRoomWrite();
  async function attach(original?: File) {
    if (!original) return;
    setPreparing(true); setError("");
    try {
      const photo = /^image\//i.test(original.type) || /\.(jpe?g|png|webp|hei[cf])$/i.test(original.name);
      let attachment = original;
      if (photo) {
        const prepared = await prepareFeedPhotoFile(original);
        const name = original.name.replace(/\.[^.]+$/, "") + ".jpg";
        attachment = new File([prepared], name, { type: "image/jpeg" });
      } else if (!/\.(pdf|txt|csv)$/i.test(original.name) || !original.size || original.size > roomFileLimit) {
        throw new Error("Choose a PDF, TXT or CSV file up to 3 MB, or a photo.");
      }
      setFile(attachment); setToken(crypto.randomUUID());
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : "Couldn’t open this file.";
      setError(file ? message + " Your previous attachment is still here." : message);
    } finally { setPreparing(false); }
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (preparing || (!text.trim() && !file)) return;
    const data = new FormData();
    data.set("operation", "message"); data.set("roomId", roomId); data.set("text", text);
    if (file) data.set("file", file);
    write.submit(data, JSON.stringify([text, token]), () => { setText(""); setFile(null); setToken(""); setError(""); });
  }
  return <form method="post" className={styles.composer} onSubmit={submit}>
    <label htmlFor={field}>Message</label>
    <textarea id={field} rows={2} maxLength={roomMessageLimit} value={text} readOnly={write.pending}
      placeholder="Write to the room…" onChange={event => setText(event.target.value)} />
    <div className={styles.tools}>
      <label className={styles.attach}><Paperclip size={16} aria-hidden="true" /> Add a file
        <input type="file" aria-describedby={field + "-formats"} accept="image/jpeg,image/png,image/webp,image/heic,image/heif,.heic,.heif,.pdf,.txt,.csv"
          disabled={preparing || write.pending} onChange={event => {
            const selected = event.currentTarget.files?.[0]; event.currentTarget.value = ""; void attach(selected);
          }} />
      </label>
      <button type="submit" className="button button-blue compact" disabled={preparing || write.pending || (!text.trim() && !file)}>
        <Send size={15} aria-hidden="true" /> {write.pending ? "Sending…" : "Send message"}
      </button>
    </div>
    <p id={field + "-formats"} className={styles.hint}>JPG, PNG, WebP or HEIC photos up to 20 MB. PDF, TXT or CSV files up to 3 MB.</p>
    {preparing && <p role="status" className={styles.hint}>Preparing attachment…</p>}
    {file && <div className={styles.filename}><Paperclip size={14} /> {file.name}
      <button type="button" aria-label="Remove attachment" disabled={preparing || write.pending} onClick={() => { setFile(null); setToken(""); setError(""); }}><X size={14} /></button>
    </div>}
    {error && <p role="alert" className={styles.error}>{error}</p>}
    <Feedback result={write.result} />
  </form>;
}
