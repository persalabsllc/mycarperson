"use server";

import { revalidatePath } from "next/cache";
import { getCurrentAccount } from "@/lib/auth";
import { changeRecommendation, createRecommendationRequest, readExternalInvitation } from "@/lib/recommendations";
import { RecommendationError } from "@/lib/recommendation-workflow";
import type { RecommendationAction, RecommendationResult } from "@/lib/recommendation-types";

function input(data: FormData, key: string) {
  const value = data.get(key);
  return typeof value === "string" ? value.trim() : "";
}
function errorMessage(err: unknown) {
  return err instanceof RecommendationError ? err.message : "Recommendations are temporarily unavailable. Please try again.";
}
function refresh() {
  revalidatePath("/account/recommendations");
  revalidatePath("/account/network");
  revalidatePath("/studio");
}

export async function requestRecommendation(_: RecommendationResult, data: FormData): Promise<RecommendationResult> {
  try {
    const account = await getCurrentAccount();
    if (!account) return { error: "Sign in to request a recommendation." };
    const path = await createRecommendationRequest(account.id,input(data,"jobId"),input(data,"recipientHandle"),input(data,"recipientName"));
    refresh();
    return path ? { path, message: "Private invitation created." } : { message: "Recommendation requested." };
  } catch (err) { return { error: errorMessage(err) }; }
}

export async function getExternalInvitation(id: string, secret: string) {
  if (typeof id !== "string" || typeof secret !== "string") return null;
  return readExternalInvitation(id,secret);
}

const messages: Record<RecommendationAction,string> = {
  show: "Recommendation published under this job.", hide: "Recommendation kept private.", cancel: "Request cancelled.",
  withdraw: "Recommendation withdrawn.", decline: "Request declined.", submit: "Recommendation sent to the profile owner.",
};
export async function recommendationAction(_: RecommendationResult, data: FormData): Promise<RecommendationResult> {
  try {
    const action = input(data,"action");
    if (!Object.hasOwn(messages, action)) return { error: "Choose a recommendation action." };
    const account = await getCurrentAccount();
    const result = await changeRecommendation(account?.id ?? null,input(data,"id"),{
      action:action as RecommendationAction, revision:input(data,"revision"), secret:input(data,"secret"),
      name:input(data,"name"),role:input(data,"role"),text:input(data,"text"),consent:input(data,"consent"),
    });
    refresh();
    revalidatePath("/" + result.handle);
    return { message: messages[action as RecommendationAction], path: result.path };
  } catch (err) { return { error: errorMessage(err) }; }
}
