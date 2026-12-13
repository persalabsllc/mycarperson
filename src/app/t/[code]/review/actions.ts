"use server";
import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { getCurrentAccount } from "@/lib/auth";
import { confirmDeskReview, manageDeskReviewCode, previewDeskReview, requestDeskReview, useDeskReviewCode } from "@/lib/desk-reviews";
import { ReviewInputError } from "@/lib/review-workflow";
import type { DeskReviewResult } from "@/lib/desk-review-types";

function errorMessage(error: unknown) {
  return error instanceof ReviewInputError ? error.message : "This review service is temporarily unavailable. Please try again.";
}
function updateProfile(path: string) {
  revalidatePath(path.split("#")[0]); revalidatePath("/"); revalidatePath("/account/activity");
}
export async function submitDeskReviewAction(code: string, _previous: DeskReviewResult, form: FormData): Promise<DeskReviewResult> {
  const ip = process.env.VERCEL ? (await headers()).get("x-vercel-forwarded-for")?.split(",")[0].trim() || "unknown" : "local";
  const draft = {name:form.get("name"),rating:form.get("rating"),text:form.get("text"),consent:form.get("consent")};
  const nonce = String(form.get("nonce"));
  try {
    if (form.get("method")==="code") {
      const path = await useDeskReviewCode(code,nonce,ip,form.get("code"),draft);
      updateProfile(path);
      return {profilePath:path};
    }
    if (form.get("method")!=="email") throw new ReviewInputError("Choose a review confirmation method.");
    await requestDeskReview(code,nonce,ip,{...draft,email:form.get("email")});
    return {sent:true};
  } catch (error) { return {error:errorMessage(error)}; }
}
export async function loadDeskReviewPreview(id: string, secret: string) {
  return previewDeskReview(id,secret);
}
export async function confirmDeskReviewAction(id: string, _previous: DeskReviewResult, form: FormData): Promise<DeskReviewResult> {
  try {
    if (form.get("publish") !== "yes") throw new ReviewInputError("Choose Publish my review to confirm.");
    const path = await confirmDeskReview(id,String(form.get("secret")));
    updateProfile(path);
    return {profilePath:path};
  } catch (error) { return {error:errorMessage(error)}; }
}
export async function issueDeskCodeAction(code: string, _: {raw?:string; error?:string; message?:string}, form: FormData) {
  try {
    const actor = await getCurrentAccount();
    if (!actor) throw new ReviewInputError("Sign in to manage desk review codes.");
    const intent = form.get("intent");
    if (intent !== "issue" && intent !== "revoke") throw new ReviewInputError("Choose a code action.");
    const raw = await manageDeskReviewCode(actor.id,code,intent==="revoke");
    return raw ? {raw} : {message:"All unused review codes for this desk were revoked."};
  } catch (error) { return {error:errorMessage(error)}; }
}
