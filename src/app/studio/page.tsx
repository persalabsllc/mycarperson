import { redirect } from "next/navigation";
import { deskTentCodeValid } from "@/lib/desk-tent-types";
import { getRecommendationRequestCount } from "@/lib/recommendations";
import { getUnreadMessageCount } from "@/lib/messages";
import { networkInviteView } from "@/lib/network-invites";
import { ResumeDeskActivationExpiry } from "@/components/desk-activation";
import { ProfileStudio } from "@/components/profile-studio";
import { ReviewManager } from "@/components/review-manager";
import { countIncomingRequests } from "@/lib/network";
import { getCurrentAccount } from "@/lib/auth";
import { getPublishedProfile } from "@/lib/member-profiles";

export const metadata = { title: "Build your profile" };
export const dynamic = "force-dynamic";

export default async function StudioPage({ searchParams }: { searchParams: Promise<{ tent?: string | string[] }> }) {
  const [account, query] = await Promise.all([getCurrentAccount(), searchParams]);
  const tent = typeof query.tent === "string" && deskTentCodeValid(query.tent) ? query.tent : undefined;
  if (tent && !account) redirect("/account?mode=login&returnTo=" + encodeURIComponent("/t/" + tent));
  const [profile, invite] = account ? await Promise.all([
    getPublishedProfile(account.handle), networkInviteView(account.id,"pending"),
  ]) : [null, null];
  const [incomingRequests, unreadMessages, pendingRecommendations] = profile
    ? await Promise.all([
        countIncomingRequests(profile.accountId),
        getUnreadMessageCount(profile.accountId),
        getRecommendationRequestCount(profile.accountId),
      ])
    : [0, 0, 0];
  return (
    <>
      {tent && <ResumeDeskActivationExpiry />}
      <ProfileStudio
        key={account?.id ?? "guest"}
        handle={account?.handle}
        published={profile}
        tent={tent}
        invitedBy={invite && (invite.viewer === "unpublished" || invite.viewer === "member") ? invite.name : undefined}
        incomingRequests={incomingRequests}
        unreadMessages={unreadMessages}
        pendingRecommendations={pendingRecommendations}
      />
      {account && profile && <ReviewManager account={account} />}
    </>
  );
}
