import { ProfileStudio } from "@/components/profile-studio";
import { ReviewManager } from "@/components/review-manager";
import { getCurrentAccount } from "@/lib/auth";
import { getPublishedProfile } from "@/lib/member-profiles";

export const metadata = { title: "Build your profile" };
export const dynamic = "force-dynamic";

export default async function StudioPage() {
  const account = await getCurrentAccount();
  const profile = account ? await getPublishedProfile(account.handle) : null;
  return (
    <>
      <ProfileStudio
        key={account?.id ?? "guest"}
        handle={account?.handle}
        published={profile}
      />
      {account && profile && <ReviewManager account={account} />}
    </>
  );
}
