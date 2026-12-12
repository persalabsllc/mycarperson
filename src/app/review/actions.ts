"use server";

import { createHash } from "node:crypto";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getCurrentAccount } from "@/lib/auth";
import { mutateState } from "@/lib/store";
import { canModerate } from "@/lib/customer-reviews";
import { reportReasons, invitationOpen, type ReportReason, type ReviewResult } from "@/lib/review-types";
import { acceptReview, issueInvitation, prepareInvitation, flagReview, applyModeration, ReviewInputError, uuidPattern } from "@/lib/review-workflow";

function errorResult(error: unknown): ReviewResult {
  return { error: error instanceof ReviewInputError ? error.message : "The service is temporarily unavailable. Please try again." };
}
function field(data: FormData, name: string) {
  const value = data.get(name);
  return typeof value === "string" ? value.trim() : "";
}

export async function createInvitation(_: ReviewResult, data: FormData): Promise<ReviewResult> {
  try {
    const account = await getCurrentAccount();
    if (!account) return { error: "Sign in to create invitations." };
    const now = Date.now();
    const { invite, path } = prepareInvitation(account.id, field(data, "label"), now);
    await mutateState(state => issueInvitation(state, invite, now), ["profiles", "reviewInvites"]);
    revalidatePath("/studio");
    return { path };
  } catch (err) { return errorResult(err); }
}

export async function revokeInvitation(_: ReviewResult, data: FormData): Promise<ReviewResult> {
  try {
    const account = await getCurrentAccount();
    if (!account) return { error: "Sign in to manage invitations." };
    const id = field(data, "id");
    await mutateState(state => {
      const invite = state.reviewInvites.find(item => item.id === id && item.accountId === account.id);
      if (!invite || !invitationOpen(invite, Date.now())) throw new ReviewInputError("This invitation is already closed.");
      invite.revokedAt = Date.now();
    }, ["reviewInvites"]);
    revalidatePath("/studio");
    return { message: "Invitation revoked." };
  } catch (err) { return errorResult(err); }
}

export async function publishReview(id: string, _: ReviewResult, data: FormData): Promise<ReviewResult> {
  if (!uuidPattern.test(id)) return { error: "Invalid review link." };
  let handle: string;
  try {
    handle = await mutateState(state => acceptReview(state, id, field(data, "secret"), {
      name: field(data, "name"), rating: field(data, "rating"),
      text: field(data, "text"), consent: field(data, "consent"),
    }, Date.now()), ["profiles", "reviewInvites", "reviews"]);
  } catch (err) { return errorResult(err); }
  revalidatePath(`/${handle}`);
  revalidatePath("/");
  revalidatePath("/studio");
  redirect(`/review/received?profile=${encodeURIComponent(handle)}`);
}

export async function reportReview(_: ReviewResult, data: FormData): Promise<ReviewResult> {
  const id = field(data, "id");
  const reason = field(data, "reason") as ReportReason;
  if (!uuidPattern.test(id) || !reportReasons.includes(reason)) return { error: "Choose a reason for reporting." };
  try {
    const ip = process.env.VERCEL ? (await headers()).get("x-vercel-forwarded-for")?.split(",")[0].trim() : "local";
    const reporterKey = createHash("sha256").update("review-report/" + (ip || "shared")).digest("hex");
    await mutateState(state => flagReview(state, id, reason, reporterKey, Date.now()), ["reviews", "authAttempts"]);
    revalidatePath("/moderation");
    return { message: "Report received. A site moderator can review it." };
  } catch (err) { return errorResult(err); }
}

export async function moderateReview(_: ReviewResult, data: FormData): Promise<ReviewResult> {
  const id = field(data, "id");
  const status = field(data, "status");
  const note = field(data, "note");
  if (!uuidPattern.test(id) || (status !== "visible" && status !== "hidden") || note.length < 3 || note.length > 250)
    return { error: "Choose a decision and enter a short moderation note." };
  try {
    const account = await getCurrentAccount();
    if (!account || !canModerate(account)) return { error: "Moderator access is required." };
    const handle = await mutateState(state => applyModeration(state, id, account, status, note, Date.now()), ["profiles", "reviews"]);
    if (handle) revalidatePath(`/${handle}`);
    revalidatePath("/");
    revalidatePath("/moderation");
    return { message: "Moderation decision saved." };
  } catch (err) { return errorResult(err); }
}
