import { RecommendationInvitation } from "@/components/recommendation-invitation";
import styles from "@/components/recommendations.module.css";

export const metadata = { title: "Coworker recommendation", referrer: "no-referrer", robots: { index: false, follow: false } };

export default async function RecommendationInvitePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <article className={`page-width inner-page ${styles.page} ${styles.invitation}`}>
    <RecommendationInvitation id={id} />
  </article>;
}
