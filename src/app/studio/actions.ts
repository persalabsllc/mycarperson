"use server";

import { revalidatePath } from "next/cache";
import { getCurrentAccount } from "@/lib/auth";
import { draftSchema, type ProfileDraft } from "@/lib/draft";
import { savePhoto } from "@/lib/photo-store";
import { normalizePhoto } from "@/lib/profile-photo";
import { archiveChangedJobs } from "@/lib/recommendations";
import { mutateState } from "@/lib/store";

type PublishResult =
  { ok: true; updatedAt: string } | { ok: false; error: string };

export async function publishProfile(
  draft: ProfileDraft,
  previousVersion: string | null,
  photoChange?: string | null,
): Promise<PublishResult> {
  const account = await getCurrentAccount();
  if (!account)
    return { ok: false, error: "Please sign in again before publishing." };
  const parsed = draftSchema.safeParse(draft);
  if (!parsed.success || parsed.data.slug !== account.handle) {
    return {
      ok: false,
      error: "Check your profile details and claimed address.",
    };
  }

  let bytes: Buffer | undefined;
  try {
    if (photoChange != null) bytes = await normalizePhoto(photoChange);
  } catch {
    return {
      ok: false,
      error:
        "The photo could not be saved. Try a different photo or remove it before publishing.",
    };
  }

  const result = await mutateState<PublishResult>(
    async (state, tx) => {
      if (
        !state.accounts.some(
          (row) => row.id === account.id && row.handle === account.handle,
        )
      ) {
        return { ok: false, error: "Your account is no longer active." };
      }
      const existing = state.profiles.find(
        (profile) => profile.handle === account.handle,
      );
      if (existing && existing.accountId !== account.id) {
        return { ok: false, error: "This address belongs to another member." };
      }
      if ((existing?.updatedAt ?? null) !== previousVersion) {
        return {
          ok: false,
          error:
            "This profile changed in another tab. Reload the studio before publishing.",
        };
      }
      const nextVersion = new Date(
        Math.max(Date.now(), existing ? Date.parse(existing.updatedAt) + 1 : 0),
      ).toISOString();
      const photo = bytes ? await savePhoto(bytes, tx) : photoChange;
      const record = {
        accountId: account.id,
        handle: account.handle,
        draft: {
          ...parsed.data,
          workHistory: parsed.data.workHistory ?? existing?.draft.workHistory ?? [],
        },
        photo: photo === undefined ? (existing?.photo ?? null) : photo,
        publishedAt: existing?.publishedAt ?? nextVersion,
        updatedAt: nextVersion,
      };
      if (existing) await archiveChangedJobs(tx, account.id, existing.draft.workHistory ?? [], record.draft.workHistory);
      if (existing) Object.assign(existing, record);
      else state.profiles.push(record);
      return { ok: true, updatedAt: nextVersion };
    },
    ["accounts", "profiles"],
  );
  if (result.ok) {
    revalidatePath("/");
    revalidatePath("/" + account.handle);
    revalidatePath("/studio");
    revalidatePath("/account/recommendations");
  }
  return result;
}
