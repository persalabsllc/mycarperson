import Link from "next/link";
import { notFound } from "next/navigation";
import { randomUUID } from "node:crypto";
import { introRecipient } from "@/lib/customer-intros";
import { CustomerIntroForm } from "@/components/customer-intro-form";
import styles from "@/components/customer-intros.module.css";

export const dynamic = "force-dynamic";
export const metadata = { title: "Customer introduction", robots: { index: false, follow: false } };

export default async function IntroPage({params}: {params: Promise<{slug: string}>}) {
  const {slug} = await params;
  const person = await introRecipient(slug);
  if (!person) notFound();
  return <div className={styles.page}>
    <Link href={"/" + slug} className={styles.back}>View professional profile</Link>
    <h1>Meet {person.name}</h1><p className={styles.role}>{person.role} at {person.dealership}</p>
    <p>Tell {person.name.split(" ")[0]} what you’re looking for and how to reach you. Your introduction goes to their private inbox.</p>
    <CustomerIntroForm handle={slug} name={person.name} clientId={randomUUID()} />
  </div>;
}
