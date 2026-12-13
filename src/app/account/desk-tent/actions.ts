"use server";

import { revalidatePath } from "next/cache";
import { getCurrentAccount } from "@/lib/auth";
import { cancelDeskRequest, claimDeskTent, deactivateDeskTent, requestDeskTent } from "@/lib/desk-tents";
import { DeskTentError, type DeskAddress } from "@/lib/desk-tent-types";

type Result = { error?: string; message?: string };
function field(data: FormData, name: string) {
  const value = data.get(name);
  return typeof value === "string" ? value : "";
}

export async function submitTentRequest(data: FormData): Promise<Result> {
  const actor = await getCurrentAccount();
  if (!actor) return { error: "Sign in again to request a desk tent." };
  const address: DeskAddress = {
    recipient: field(data, "recipient"), dealership: field(data, "dealership"),
    line1: field(data, "line1"), line2: field(data, "line2"),
    city: field(data, "city"), state: field(data, "state"), zip: field(data, "zip"),
  };
  try {
    await requestDeskTent(actor.id, field(data, "clientId"), address);
    revalidatePath("/account/desk-tent");
    revalidatePath("/moderation/desk-tents");
    return { message: "Desk tent requested." };
  } catch (error) {
    if (error instanceof DeskTentError) return { error: error.message };
    throw error;
  }
}

export async function manageTent(operation: "cancel" | "deactivate", id: string): Promise<Result> {
  const actor = await getCurrentAccount();
  if (!actor) return { error: "Sign in again to manage your tent." };
  try {
    if (operation === "cancel") await cancelDeskRequest(actor.id, id);
    else if (operation === "deactivate") await deactivateDeskTent(actor.id, id);
    else return { error: "Choose a desk tent action." };
    revalidatePath("/account/desk-tent");
    revalidatePath("/moderation/desk-tents");
    if (operation === "deactivate") revalidatePath("/t/" + id);
    return { message: operation === "cancel" ? "Request canceled." : "Tent deactivated." };
  } catch (error) {
    if (error instanceof DeskTentError) return { error: error.message };
    throw error;
  }
}

export async function activateTent(publicCode: string, secret: string): Promise<Result> {
  const actor = await getCurrentAccount();
  if (!actor) return { error: "Sign in again to claim this tent." };
  try {
    await claimDeskTent(actor.id, publicCode, secret);
    revalidatePath("/t/" + publicCode);
    revalidatePath("/account/desk-tent");
    return { message: "Your desk tent is active." };
  } catch (error) {
    if (error instanceof DeskTentError) return { error: error.message };
    throw error;
  }
}
