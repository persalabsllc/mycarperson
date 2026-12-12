import type { FeedPerson } from "./feed-types";

export const maxCommentLength = 800;
export const commentPageSize = 20;
export type CommentSource = "post" | "job";
export type FeedComment = {
  id: string;
  parentId: string | null;
  author: FeedPerson | null;
  mine: boolean;
  text: string;
  createdAt: string;
  deleted: boolean;
  replyCount: number;
};
export type CommentPage = { items: FeedComment[]; nextCursor: string | null };
