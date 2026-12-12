"use server";

import { revalidatePath } from "next/cache";
import { getCurrentAccount } from "@/lib/auth";
import { createFeedUpdate, removeFeedItem, shareToFeed } from "@/lib/feed";
import type { FeedActionResult } from "@/lib/feed-types";
import { FeedError } from "@/lib/feed-validation";

async function mutate(write: (memberId: string) => Promise<string>): Promise<FeedActionResult> {
  const account = await getCurrentAccount();
  if (!account) return { error: "Sign in to use your network." };
  try {
    const message = await write(account.id);
    revalidatePath("/account/feed");
    return { message };
  } catch (error) {
    if (error instanceof FeedError) return { error: error.message };
    throw error;
  }
}

export async function createUpdate(_previous: FeedActionResult, data: FormData) {
  return mutate(id => createFeedUpdate(id, data.get("clientId"), data.get("text")));
}

export async function shareFeedItem(_previous: FeedActionResult, data: FormData) {
  return mutate(id => shareToFeed(id, data.get("clientId"), data.get("type"), data.get("targetId"), data.get("text")));
}

export async function deleteFeedItem(_previous: FeedActionResult, data: FormData) {
  return mutate(id => removeFeedItem(id, data.get("id")));
}
