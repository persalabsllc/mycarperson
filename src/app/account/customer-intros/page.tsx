import Link from "next/link";
import { getCurrentAccount } from "@/lib/auth";
import { listCustomerIntros } from "@/lib/customer-intros";
import { contactMethods, introStatuses } from "@/lib/customer-intro-types";
import { IntroManage } from "@/components/customer-intro-manage";
import styles from "@/components/customer-intros.module.css";

export const dynamic = "force-dynamic";
export const metadata = { title: "Customer introductions", robots: {index: false, follow: false} };

export default async function CustomerIntrosPage({searchParams}: {searchParams: Promise<{page?: string; intro?: string}>}) {
  const account = await getCurrentAccount();
  if (!account) return <div className={styles.page}><h1>Customer introductions</h1><p>Sign in to open your private inbox.</p>
    <Link className="button button-blue" href="/account?mode=login&returnTo=%2Faccount%2Fcustomer-intros">Sign in</Link></div>;
  const params = await searchParams;
  const {items, hasMore, page} = await listCustomerIntros(account.id, params.intro ? 1 : Number(params.page), params.intro);
  const base = "/account/customer-intros?page=";
  return <div className={styles.page}><Link className={styles.back} href="/account">Your account</Link>
    <h1>Customer introductions</h1><p>People who asked you to get in touch. Follow up using the contact method they chose.</p>
    {params.intro && <p><Link href="/account/customer-intros">View all introductions</Link></p>}
    {items.length === 0 && <div className={styles.empty}><h2>{params.intro ? "Introduction unavailable" : page === 1 ? "No introductions yet" : "No more introductions"}</h2>
      {page === 1 && !params.intro && <p>People can share your introduction link from <Link href={"/" + account.handle}>your public profile</Link>.</p>}</div>}
    {items.map(item => <article id={`intro-${item.id}`} key={item.id} className={styles.item}>
      <div className={styles.heading}><h2>{item.name}</h2><span>{introStatuses[item.status]}</span></div>
      <time dateTime={item.createdAt}>{new Date(item.createdAt).toLocaleDateString("en-US", {month:"short",day:"numeric",year:"numeric",timeZone:"UTC"})}</time>
      <p className={styles.need}>{item.need}</p>
      <p><strong>{contactMethods[item.method]}</strong> · {item.contact}</p>
      <IntroManage key={item.revision} id={item.id} revision={item.revision} status={item.status} />
    </article>)}
    {(page > 1 || hasMore) && <nav className={styles.actions} aria-label="Introduction pages">
      {page > 1 && <Link href={base + (page - 1)}>Previous</Link>}{hasMore && <Link href={base + (page + 1)}>Next</Link>}</nav>}
  </div>;
}
