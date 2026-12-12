import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentAccount } from "@/lib/auth";
import { listActivity } from "@/lib/activity";
import { MessageTime } from "@/components/message-activity";
import { actOnActivity, markAllRead } from "./actions";
import s from "@/components/activity-inbox.module.css";

export const dynamic = "force-dynamic";
export const metadata = { title: "Activity inbox", robots: { index: false, follow: false } };

type Query = { view?:string; date?:string; key?:string; unavailable?:string };
export default async function ActivityPage({searchParams}: {searchParams:Promise<Query>}) {
  const account = await getCurrentAccount();
  if (!account) redirect("/account?mode=login&returnTo=%2Faccount%2Factivity");
  const q = await searchParams;
  const unread = q.view === "unread";
  const stamp = typeof q.date === "string" ? new Date(q.date) : null;
  const before = typeof q.date === "string" && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{6}Z$/.test(q.date)
    && stamp && Number.isFinite(stamp.getTime()) && stamp.toISOString().slice(0,23) === q.date.slice(0,23) && !q.date.startsWith("0000-") && typeof q.key === "string" && /^[a-z0-9-]{1,120}$/.test(q.key)
    ? {date:q.date,key:q.key} : null;
  const rows = await listActivity(account.id,unread,before);
  const visible = rows.slice(0,30);
  const last = visible.at(-1);
  return <div className={s.wrap}>
    <Link href="/account/feed" className="text-link">← Across the Lot</Link>
    <div className={s.head}><h1>Activity inbox</h1>
      {rows.some(item => item.unread) && <form action={markAllRead}><button>Mark all read</button></form>}
    </div>
    <nav className={s.filters} aria-label="Activity filters">
      <Link href="/account/activity" aria-current={!unread ? "page" : undefined}>All activity</Link>
      <Link href="/account/activity?view=unread" aria-current={unread ? "page" : undefined}>Unread</Link>
      <Link href="/account/customer-intros">Customer introductions</Link>
    </nav>
    {q.unavailable === "1" && <p role="status" className={s.notice}>That item is no longer available.</p>}
    {visible.length ? <ul className={s.list}>{visible.map(item => <li key={item.key} className={s.row} data-unread={item.unread}>
      <div className={s.info}><strong>{item.title}</strong><span className={s.detail}>{item.detail}</span>
        <small>{item.unread && "Unread · "}<MessageTime value={item.happened.toISOString()}/></small></div>
      <form action={actOnActivity} className={s.controls}>
        <input type="hidden" name="event" value={item.key}/>
        <button name="action" value="open">Open</button>
        {item.unread && <button name="action" value="read">Mark read</button>}
      </form>
    </li>)}</ul> : <p className={s.notice}>{unread ? "You’re all caught up." : before ? "No earlier activity." : "Your inbox is quiet. Replies, invitations and customer introductions will appear here."}</p>}
    {rows.length>30 && last && <Link className="text-link" href={'/account/activity?'+new URLSearchParams({view:unread?'unread':'all',date:last.cursor_date,key:last.key})}>Earlier activity →</Link>}
  </div>;
}
