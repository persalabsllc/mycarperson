"use server";

import { revalidatePath } from "next/cache";
import { getCurrentAccount } from "@/lib/auth";
import type { CareerResult } from "@/lib/career-types";
import { CareerError, isJobId } from "@/lib/career-validation";
import { persistJob, removeJobResponse, setJobStatus, submitJobResponse, updateJobResponse } from "@/lib/career-mutations";

function text(form: FormData, key: string) {
  const value = form.get(key);
  return typeof value === "string" ? value : "";
}

async function change(
  form: FormData,
  success: string,
  write: (actor: string, id: string, revision: string) => Promise<unknown>,
  publicChange = false,
): Promise<CareerResult> {
  const account = await getCurrentAccount();
  if (!account) return { error: "Sign in to manage your careers activity." };
  const id = text(form, "jobId");
  if (!isJobId(id)) return { error: "This opening is unavailable." };
  try {
    await write(account.id, id, text(form, "revision"));
  } catch (error) {
    if (error instanceof CareerError) return { error: error.message };
    throw error;
  }
  revalidatePath("/account/careers");
  revalidatePath("/account/careers/" + id);
  if (publicChange) revalidatePath("/account/feed");
  return { jobId: id, message: success };
}

export async function saveJob(_previous: CareerResult, form: FormData) {
  return change(form, "Opening saved.", (actor, id, revision) => persistJob(actor, id, revision, {
    title: form.get("title"), dealership: form.get("dealership"), department: form.get("department"),
    location: form.get("location"), payPlan: form.get("payPlan"), schedule: form.get("schedule"),
    brands: form.get("brands"), description: form.get("description"),
  }), true);
}

export async function changeJobStatus(_previous: CareerResult, form: FormData) {
  return change(form, "Opening status updated.", (actor, id, revision) =>
    setJobStatus(actor, id, revision, text(form, "status")), true);
}

export async function respondToJob(_previous: CareerResult, form: FormData) {
  return change(form, "Your response was saved.", (actor, id, revision) =>
    submitJobResponse(actor, id, revision, form.get("note")));
}

export async function withdrawJobResponse(_previous: CareerResult, form: FormData) {
  return change(form, "Your response was withdrawn.", removeJobResponse);
}

export async function reviewJobResponse(_previous: CareerResult, form: FormData) {
  return change(form, "Response updated.", (actor, id, revision) =>
    updateJobResponse(actor, id, text(form, "responseId"), revision, form.get("status"), form.get("reply")));
}
