import Link from "next/link";
import styles from "@/components/reviews.module.css";
export const metadata = { title: "Review published", robots: { index: false, follow: false } };
export default async function ReviewReceived({ searchParams }: { searchParams: Promise<{ profile?: string }> }) {
  const { profile } = await searchParams;
  const href = profile && /^[a-z0-9-]{2,60}$/.test(profile) ? `/${profile}#reviews` : "/";
  return <div className={styles.page}><section className="studio-section">
    <h1>Thank you for your review</h1>
    <p className={styles.intro}>Your review has been published.</p>
    <Link className="button button-blue" href={href}>View profile</Link>
  </section></div>;
}
