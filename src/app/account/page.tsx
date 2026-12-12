import { getCurrentAccount } from "@/lib/auth";
import { accountReturnPath } from "@/lib/account-return";
import { AccountPanel } from "./panel";
import styles from "./account.module.css";

export const metadata = { title: "Your account", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function AccountPage({ searchParams }: { searchParams: Promise<{ mode?: string; handle?: string; returnTo?: string }> }) {
  const query = await searchParams;
  const mode = query.mode === "login" || query.mode === "recover" ? query.mode : "register";
  const handle = typeof query.handle === "string" ? query.handle.slice(0, 50) : "";
  return (
    <div className={styles.wrap}>
      <AccountPanel key={mode} owner={await getCurrentAccount()} mode={mode} defaultHandle={handle} returnTo={accountReturnPath(query.returnTo)} />
    </div>
  );
}
