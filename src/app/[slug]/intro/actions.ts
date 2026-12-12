"use server";
import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { submitCustomerIntro } from "@/lib/customer-intros";
import { CustomerIntroError } from "@/lib/customer-intro-validation";
import type { IntroResult } from "@/lib/customer-intro-types";

export async function sendIntroduction(_prev: IntroResult, form: FormData): Promise<IntroResult> {
  // Vercel sets this edge header. Never trust a client-supplied forwarding header.
  const source = process.env.VERCEL ? (await headers()).get("x-vercel-forwarded-for")?.split(",")[0].trim() || "unknown" : "local";
  try {
    await submitCustomerIntro(String(form.get("handle")), String(form.get("clientId")), source, {
      name: form.get("name"), method: form.get("method"), contact: form.get("contact"),
      need: form.get("need"), consent: form.get("consent"),
    });
  } catch (error) {
    if (error instanceof CustomerIntroError) return { error: error.message };
    throw error;
  }
  revalidatePath("/account/customer-intros");
  revalidatePath("/account/activity");
  return { sent: true };
}
