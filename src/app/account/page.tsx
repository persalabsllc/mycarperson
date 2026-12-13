import { redirect } from "next/navigation";
import { memberLanding } from "@/lib/member-landing";
import { getCurrentAccount } from "@/lib/auth";
import { accountReturnPath } from "@/lib/account-return";
import { ResumeDeskActivationExpiry } from "@/components/desk-activation";
import { AccountPanel } from "./panel";
import styles from "./account.module.css";

export const metadata = { title: "Your account", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function AccountPage({ searchParams }: { searchParams: Promise<{ mode?: string; handle?: string; returnTo?: string }> }) {
  const [query, owner] = await Promise.all([searchParams, getCurrentAccount()]);
  if (owner && query.mode === "login") redirect(await memberLanding(owner.id, query.returnTo));
  const mode = query.mode === "register" || query.mode === "recover" ? query.mode : "login";
  const handle = typeof query.handle === "string" ? query.handle.slice(0, 50) : "";
  return (
    <div className={styles.wrap}>
      <ResumeDeskActivationExpiry />
      <AccountPanel key={mode} owner={owner} mode={mode} defaultHandle={handle} returnTo={accountReturnPath(query.returnTo)} />
    </div>
  );
}
