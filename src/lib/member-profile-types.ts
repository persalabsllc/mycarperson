import type { ProfileDraft } from "./draft";

export type MemberProfile = {
  accountId: string;
  handle: string;
  draft: ProfileDraft;
  photo: string | null;
  publishedAt: string;
  updatedAt: string;
};
