import "server-only";
import { accountReturnPath } from "./account-return";
import { readDocument } from "./store";

export async function memberLanding(accountId: string, returnTo: unknown) {
  const requested = accountReturnPath(returnTo);
  if (requested) return requested;
  const profile = await readDocument("profiles", accountId);
  return profile ? "/account/feed" : "/studio";
}
