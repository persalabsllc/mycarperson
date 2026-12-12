"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getCurrentAccount } from "@/lib/auth";
import { decideReferral, ReferralError, suggestColleague } from "@/lib/job-referrals";

export type ReferralResult = { ok?: boolean; message?: string };
const validId = z.string().uuid();
const decisions = z.enum(["accept","decline","cancel","withdraw"]);

export async function handleReferral(_: ReferralResult, data: FormData): Promise<ReferralResult> {
  const account = await getCurrentAccount();
  if (!account) return { message: "Sign in to manage introductions." };
  const action = data.get("action");
  const note = String(data.get("note") ?? "").trim();
  if (note.length > 800 || Array.from(note).some(ch => ch.charCodeAt(0) < 32 && !"\t\r\n".includes(ch))) {
    return { message: "Enter a plain-text note of up to 800 characters." };
  }
  try {
    let jobId: string;
    let message: string;
    if (action === "suggest") {
      jobId = validId.parse(data.get("jobId"));
      const candidate = z.string().min(1).max(150).parse(data.get("candidate"));
      await suggestColleague(account.id,jobId,candidate,note);
      message = "Your colleague can now review the suggestion in their introductions.";
    } else {
      const decision = decisions.parse(action);
      jobId = await decideReferral(account.id,validId.parse(data.get("id")),validId.parse(data.get("revision")),decision,note);
      message = { accept: "Introduction shared with the hiring member.", decline: "Suggestion declined.", cancel: "Suggestion cancelled.", withdraw: "Introduction withdrawn." }[decision];
    }
    revalidatePath(`/account/careers/${jobId}`);
    revalidatePath("/account/careers/referrals");
    revalidatePath("/account/careers");
    revalidatePath("/account/feed");
    return { ok: true, message };
  } catch (error) {
    if (error instanceof ReferralError) return { message: error.message };
    if (error instanceof z.ZodError) return { message: "Choose a valid colleague or suggestion and try again." };
    throw error;
  }
}
