import { redirect } from "next/navigation";
import { getCurrentAccount } from "@/lib/auth";
import { readDocument } from "@/lib/store";

export const dynamic = "force-dynamic";
export const metadata = { title: "My profile", robots: { index: false, follow: false } };

export default async function MyProfilePage() {
  const account = await getCurrentAccount();
  if (!account) redirect("/account?mode=login&returnTo=%2Faccount%2Fprofile");
  const profile = await readDocument("profiles", account.id);
  redirect(profile ? `/${profile.handle}` : "/studio");
}
