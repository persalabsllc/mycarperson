import { readByField } from "@/lib/store";
import type { MemberProfile } from "./member-profile-types";

export async function getPublishedProfile(
  handle: string,
): Promise<MemberProfile | null> {
  const [profile] = await readByField("profiles", "handle", handle);
  return profile ?? null;
}
