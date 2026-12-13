import { notFound } from "next/navigation";
import { DeskReviewConfirmation } from "@/components/desk-review-confirmation";
import { uuidPattern } from "@/lib/review-workflow";
import styles from "@/components/reviews.module.css";

export const dynamic = "force-dynamic";
export const metadata = { title:"Confirm your desk review", robots:{index:false,follow:false}, referrer:"no-referrer" as const };

export default async function DeskReviewConfirmationPage({params}: {params: Promise<{id:string}>}) {
  const {id} = await params;
  if (!uuidPattern.test(id)) notFound();
  return <div className={styles.page}><section className="studio-section"><h1>Confirm your desk review</h1><DeskReviewConfirmation id={id}/></section></div>;
}
