"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { assignDeskTent, createDeskBatch, shipDeskTent, voidAdminDeskTent } from "@/lib/desk-tents";
import { DeskTentError } from "@/lib/desk-tent-types";

export type FulfillmentResult = { error?: string };

function field(form: FormData, key: string, length: number) {
  const value = form.get(key);
  return typeof value === "string" && value.length <= length ? value.trim() : "";
}

export async function updateFulfillment(_previous: FulfillmentResult, form: FormData): Promise<FulfillmentResult> {
  const mode = field(form, "operation", 12);
  const params = new URLSearchParams();
  const page = field(form, "page", 7);
  if (/^[1-9]\d*$/.test(page)) params.set("page", page);
  try {
    if (mode === "batch") {
      const requestKey = field(form, "requestKey", 36);
      const count = Number(field(form, "count", 4));
      if (!Number.isInteger(count) || count < 1 || count > 1000) return { error: "Enter a quantity from 1 to 1,000." };
      const batchId = await createDeskBatch(requestKey, count, field(form, "label", 60));
      params.set("batch", batchId);
      params.delete("page");
    } else {
      const code = field(form, "code", 64);
      if (mode === "assign") await assignDeskTent(field(form, "requestId", 48), code);
      else if (mode === "mail") await shipDeskTent(code);
      else if (mode === "void") await voidAdminDeskTent(code);
      else return { error: "Choose a fulfillment action." };
    }
  } catch (error) {
    return { error: error instanceof DeskTentError ? error.message : "The update could not be confirmed. Refresh the queue before trying again." };
  }
  params.set("notice", mode);
  revalidatePath("/moderation/desk-tents");
  redirect("/moderation/desk-tents?" + params);
}
