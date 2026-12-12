"use server";

import { revalidatePath } from "next/cache";
import { getCurrentAccount } from "@/lib/auth";
import { createFeedUpdate, removeFeedItem, shareToFeed } from "@/lib/feed";
import type { FeedActionResult } from "@/lib/feed-types";
import { FeedError } from "@/lib/feed-validation";
import { prepareFeedPhoto } from "@/lib/feed-photo";
import { readDocument } from "@/lib/store";

async function mutate(write: (memberId: string) => Promise<string>): Promise<FeedActionResult> {
  const account = await getCurrentAccount();
  if (!account) return { error: "Sign in to use your network." };
  try {
    const message = await write(account.id);
    revalidatePath("/account/feed");
    revalidatePath(`/${account.handle}`);
    return { message };
  } catch (error) {
    if (error instanceof FeedError) return { error: error.message };
    throw error;
  }
}

export async function createUpdate(_previous: FeedActionResult, data: FormData) {
  return mutate(async id => {
    const uploads = data.getAll("photo");
    const file = uploads[0];
    if (uploads.length > 1 || typeof file === "string") throw new FeedError("Choose one photo for this update.");
    if (file && (file.size || file.name)) {
      if (!await readDocument("profiles", id)) throw new FeedError("Publish your profile before posting a photo.");
      const photo = await prepareFeedPhoto(file);
      return createFeedUpdate(id, data.get("clientId"), data.get("text"), photo, data.get("photoAlt"));
    }
    return createFeedUpdate(id, data.get("clientId"), data.get("text"), null, data.get("photoAlt"));
  });
}

export async function shareFeedItem(_previous: FeedActionResult, data: FormData) {
  return mutate(id => shareToFeed(id, data.get("clientId"), data.get("type"), data.get("targetId"), data.get("text")));
}

export async function deleteFeedItem(_previous: FeedActionResult, data: FormData) {
  return mutate(id => removeFeedItem(id, data.get("id")));
}
