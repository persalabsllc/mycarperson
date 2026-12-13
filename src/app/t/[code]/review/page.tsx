import Link from "next/link";
import { notFound } from "next/navigation";
import { randomUUID } from "node:crypto";
import { activeDeskTentTarget } from "@/lib/desk-tents";
import { deskTentCodeValid } from "@/lib/desk-tent-types";
import { database } from "@/lib/database";
import { deskReviewEmailReady } from "@/lib/desk-review-email";
import { DeskReviewForm } from "@/components/desk-review-form";
import styles from "@/components/reviews.module.css";

export const dynamic = "force-dynamic";
export const metadata = {title:"Leave a desk review", robots:{index:false,follow:false},referrer:"no-referrer" as const};

export default async function DeskReviewPage({params}: {params: Promise<{code:string}>}) {
  const {code} = await params;
  const pro = deskTentCodeValid(code) && await activeDeskTentTarget(await database(),code);
  if (!pro) notFound();
  return <div className={styles.page}><Link href={"/t/"+code}>Back to the desk card</Link>
    <section className="studio-section"><h1>Review {pro.name}</h1>
      <p className={styles.intro}>Share your firsthand experience, whether you purchased a vehicle or just stopped in. You can leave a review without an account.</p>
      <DeskReviewForm code={code} nonce={randomUUID()} emailAvailable={deskReviewEmailReady()}/>
    </section></div>;
}
