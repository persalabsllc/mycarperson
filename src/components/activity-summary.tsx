import Link from "next/link";
import { ArrowRight, Inbox } from "lucide-react";
import { getCurrentAccount } from "@/lib/auth";
import { activityCount } from "@/lib/activity";
import s from "./activity-inbox.module.css";

export async function ActivitySummary() {
  const account = await getCurrentAccount();
  if (!account) return null;
  const count = await activityCount(account.id);
  return <Link href="/account/activity" className={s.summary}>
    <Inbox size={22} aria-hidden="true" />
    <span><strong>Activity inbox</strong><small>{count ? `${count} unread ${count === 1 ? "item" : "items"}` : "You’re all caught up"}</small></span>
    <ArrowRight size={18} aria-hidden="true" />
  </Link>;
}
