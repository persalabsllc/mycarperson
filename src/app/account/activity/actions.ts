"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getCurrentAccount } from "@/lib/auth";
import { readActivity } from "@/lib/activity";

async function member() {
  const account = await getCurrentAccount();
  if (!account) redirect("/account?mode=login&returnTo=%2Faccount%2Factivity");
  return account.id;
}

function refreshInbox() {
  revalidatePath("/account/feed");
  revalidatePath("/account/activity");
}

export async function actOnActivity(form: FormData) {
  const actor = await member();
  const key = form.get("event");
  if (typeof key !== "string" || !/^[a-z0-9-]{1,120}$/.test(key)) return;
  const href = await readActivity(actor,key);
  refreshInbox();
  if (form.get("action") === "open") redirect(href ?? "/account/activity?unavailable=1");
}

export async function markAllRead() {
  await readActivity(await member(),null);
  refreshInbox();
}
