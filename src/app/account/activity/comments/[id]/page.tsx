import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getCurrentAccount } from "@/lib/auth";
import { activityComment } from "@/lib/activity";
import { ActivityReply } from "./reply";
import s from "@/components/activity-inbox.module.css";

export const dynamic = "force-dynamic";
export const metadata = { title: "Feed conversation", robots: { index: false, follow: false } };
export default async function CommentPage({params}:{params:Promise<{id:string}>}) {
  const {id} = await params;
  const member = await getCurrentAccount();
  if (!member) redirect("/account?mode=login&returnTo="+encodeURIComponent("/account/activity/comments/"+id));
  const item = await activityComment(member.id,id);
  if (!item) notFound();
  return <div className={s.wrap}><Link href="/account/activity" className="text-link">← Activity inbox</Link>
    <h1>{item.subject}</h1>{item.post && <p className={s.context}>{item.post}</p>}
    {item.parent_body && <div className={s.context}><strong>Earlier comment</strong><p>{item.parent_body}</p></div>}
    <article className={s.context}><Link href={"/"+item.handle}>{item.author}</Link><p>{item.text}</p></article>
    <ActivityReply source={item.source} itemId={item.item_id} parentId={item.parent_id??item.id}/>
  </div>;
}
