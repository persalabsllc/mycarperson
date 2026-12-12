"use server";

import { getCurrentAccount } from "@/lib/auth";
import type { CommentPage, CommentSource } from "@/lib/comment-types";
import { CommentUnavailable } from "@/lib/comment-validation";
import { addFeedComment, readThread, removeFeedComment } from "@/lib/feed-comments";
import { FeedError } from "@/lib/feed-validation";

type Result = { page?: CommentPage; message?: string; error?: string; unavailable?: "thread" | "parent" };

async function unavailable(memberId: string, source: CommentSource, itemId: string, parentId: string | null): Promise<Result> {
  if (parentId && await readThread(memberId, source, itemId, null)) {
    return { unavailable: "parent", error: "This comment has changed. The discussion has been refreshed." };
  }
  return { unavailable: "thread", error: "This discussion is no longer available." };
}

async function access(source: CommentSource, itemId: string, parentId: string | null,
  work: (memberId: string) => Promise<Result>): Promise<Result> {
  const member = await getCurrentAccount();
  if (!member) return { unavailable: "thread", error: "Sign in again to view this discussion." };
  try {
    const result = await work(member.id);
    return result.page ? result : unavailable(member.id, source, itemId, parentId);
  } catch (error) {
    if (error instanceof CommentUnavailable) return unavailable(member.id, source, itemId, parentId);
    if (error instanceof FeedError) return { error: error.message };
    throw error;
  }
}

export async function loadComments(source: CommentSource, itemId: string, parentId: string | null = null, before?: string): Promise<Result> {
  return access(source, itemId, parentId, async memberId => ({
    page: await readThread(memberId, source, itemId, parentId, before) ?? undefined,
  }));
}

export async function postComment(source: CommentSource, itemId: string, parentId: string | null, body: string, clientId: string): Promise<Result> {
  return access(source, itemId, parentId, async memberId => {
    await addFeedComment(memberId, source, itemId, parentId, body, clientId);
    return { page: await readThread(memberId, source, itemId, parentId) ?? undefined,
      message: parentId ? "Reply posted." : "Comment posted." };
  });
}

export async function removeComment(source: CommentSource, itemId: string, parentId: string | null, commentId: string): Promise<Result> {
  return access(source, itemId, parentId, async memberId => {
    await removeFeedComment(memberId, source, itemId, commentId);
    return { page: await readThread(memberId, source, itemId, parentId) ?? undefined,
      message: parentId ? "Reply removed." : "Comment removed." };
  });
}
