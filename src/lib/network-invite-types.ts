export const networkInviteToken = /^[A-Za-z0-9_-]{43}$/;
export type InviteActionResult = { error?: string; message?: string; token?: string; id?: string; inviterName?: string };
export type ManagedInvite = { id: string; label: string; expiresAt: string; createdAt: string };
export type InviteView = {
  name: string; handle: string; role: string; dealership: string;
  viewer: "guest" | "self" | "unpublished" | "member" | "accepted" | "declined";
  edgeRevision: string;
};

export function personalInvitePath(value: unknown): boolean {
  return typeof value === "string" && value.startsWith("/invite/") && networkInviteToken.test(value.slice(8));
}
