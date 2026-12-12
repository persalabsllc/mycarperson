"use server";
import { revalidatePath } from "next/cache";
import { getCurrentAccount } from "@/lib/auth";
import { manageCustomerIntro } from "@/lib/customer-intros";
import { CustomerIntroError } from "@/lib/customer-intro-validation";
import type { IntroResult } from "@/lib/customer-intro-types";

export async function changeIntroduction(_prev: IntroResult, form: FormData): Promise<IntroResult> {
  const account = await getCurrentAccount();
  if (!account) return { error: "Sign in to manage your introductions." };
  try {
    await manageCustomerIntro(account.id, String(form.get("id")), String(form.get("revision")), form.get("status"));
  } catch (error) {
    if (error instanceof CustomerIntroError) return { error: error.message };
    throw error;
  }
  revalidatePath("/account/customer-intros");
  revalidatePath("/account/activity");
  return { message: "Introduction updated." };
}
