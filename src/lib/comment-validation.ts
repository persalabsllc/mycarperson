import { maxCommentLength, type CommentSource } from "./comment-types";
import { FeedError } from "./feed-validation";

export class CommentUnavailable extends FeedError {
  constructor() {
    super("This discussion is no longer available.");
  }
}

export function commentSource(input: unknown): CommentSource {
  if (input !== "post" && input !== "job") throw new CommentUnavailable();
  return input;
}

export function commentText(input: unknown) {
  if (typeof input !== "string") throw new FeedError("Write a comment before posting.");
  const text = input.replace(/\r\n?/g, "\n").trim();
  if (!text || text.length > maxCommentLength || /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u.test(text)) {
    throw new FeedError(`Write a comment between 1 and ${maxCommentLength} characters.`);
  }
  return text;
}

export function commentCursor(input?: string) {
  if (input == null) return null;
  if (!/^[1-9][0-9]{0,18}$/.test(input) || BigInt(input) > 9223372036854775807n) {
    throw new FeedError("Refresh the discussion to load more comments.");
  }
  return input;
}
