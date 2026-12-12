"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getCurrentAccount } from "@/lib/auth";
import { createNetworkInvite, NetworkInviteError, rememberNetworkInvite, resolveNetworkInvite, revokeNetworkInvite } from "@/lib/network-invites";
import type { InviteActionResult } from "@/lib/network-invite-types";

async function member() {
  const account = await getCurrentAccount();
  if (!account) throw new NetworkInviteError("Sign in to manage your invitation.");
  return account;
}

function errorResult(error: unknown): InviteActionResult {
  if (error instanceof NetworkInviteError) return { error:error.message };
  throw error;
}

export async function makeInvite(_: InviteActionResult, form: FormData): Promise<InviteActionResult> {
  try {
    const actor = await member();
    const created = await createNetworkInvite(actor.id,form.get("label") ?? "");
    revalidatePath("/account/network");
    return created;
  } catch (error) { return errorResult(error); }
}

export async function revokeInvite(_: InviteActionResult, form: FormData): Promise<InviteActionResult> {
  try {
    const actor = await member();
    await revokeNetworkInvite(actor.id,form.get("id"));
    revalidatePath("/account/network");
    return { message:"Invitation revoked." };
  } catch (error) { return errorResult(error); }
}

export async function respondToInvite(_: InviteActionResult, form: FormData): Promise<InviteActionResult> {
  let returnPath: string;
  try {
    const actor = await member();
    const ref = form.get("ref"), action = form.get("action"), revision = form.get("revision");
    if (typeof ref !== "string" || typeof revision !== "string" || ref.length > 43) throw new NetworkInviteError("This invitation is unavailable.");
    if (action === "publish") {
      await rememberNetworkInvite(actor.id,ref);
      returnPath = "/studio";
    } else {
      if (action !== "accept" && action !== "decline") throw new NetworkInviteError("Choose how to respond to this invitation.");
      await resolveNetworkInvite(actor.id,ref,action,revision);
      revalidatePath("/account/network");
      revalidatePath("/account/feed");
      revalidatePath("/[slug]","page");
      returnPath = "/invite/" + ref;
    }
  } catch (error) { return errorResult(error); }
  redirect(returnPath);
}
