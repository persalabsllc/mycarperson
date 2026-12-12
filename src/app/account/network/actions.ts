"use server";

import { revalidatePath } from "next/cache";
import { getCurrentAccount } from "@/lib/auth";
import type { ConnectionAction, ConnectionResult } from "@/lib/connection-types";
import { ConnectionError } from "@/lib/connection-workflow";
import { updateConnection } from "@/lib/network";

const actions = new Set<ConnectionAction>(["request", "accept", "decline", "cancel", "disconnect"]);

export async function connectionAction(_: ConnectionResult, data: FormData): Promise<ConnectionResult> {
  const action = data.get("action") as ConnectionAction;
  const handle = data.get("handle");
  const revision = data.get("revision") ?? "";
  if (!actions.has(action) || typeof handle !== "string" || handle.length > 50 ||
      !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(handle) || typeof revision !== "string" || revision.length > 36)
    return { error: "This connection request is unavailable." };
  try {
    const account = await getCurrentAccount();
    if (!account) return { error: "Sign in to manage your network." };
    const message = await updateConnection(account.id, handle, action, revision);
    revalidatePath("/account/network");
    revalidatePath("/account/feed");
    revalidatePath("/studio");
    revalidatePath("/" + handle);
    return { message };
  } catch (err) {
    return { error: err instanceof ConnectionError ? err.message : "Your network is temporarily unavailable. Please try again." };
  }
}
