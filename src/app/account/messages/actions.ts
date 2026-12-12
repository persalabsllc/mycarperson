"use server";

import { revalidatePath } from "next/cache";
import { getCurrentAccount } from "@/lib/auth";
import { sendPrivateMessage, readThroughMessage } from "@/lib/messages";
import { MessageError } from "@/lib/message-validation";
import type { MessageResult } from "@/lib/message-types";

export async function sendMessage(_: MessageResult, form: FormData): Promise<MessageResult> {
  const handle = form.get("handle");
  const revision = form.get("revision");
  const clientId = form.get("clientId");
  if (typeof handle !== "string" || typeof revision !== "string" || typeof clientId !== "string") {
    return { error: "Open the conversation again and retry." };
  }
  try {
    const account = await getCurrentAccount();
    if (!account) return { error: "Sign in to send a message." };
    const sentId = await sendPrivateMessage(account.id, handle, revision, clientId, form.get("text"));
    revalidatePath("/account/messages");
    revalidatePath("/account/messages/" + handle);
    return { sentId, clientId };
  } catch (error) {
    return { error: error instanceof MessageError ? error.message : "Delivery could not be confirmed. Retry this message." };
  }
}

export async function markMessagesRead(handle: string, revision: string, throughId: string) {
  const account = await getCurrentAccount();
  if (account) await readThroughMessage(account.id, handle, revision, throughId);
}
