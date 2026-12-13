import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { QrCode } from "lucide-react";
import { getCurrentAccount } from "@/lib/auth";
import { readDocument } from "@/lib/store";
import { resolveDeskTent } from "@/lib/desk-tents";
import { deskTentCodeValid } from "@/lib/desk-tent-types";
import { CaptureDeskActivation, ClearDeskActivation } from "@/components/desk-activation";
import { TentClaimForm } from "@/components/desk-tent-controls";
import styles from "@/components/desk-tent.module.css";

export const dynamic = "force-dynamic";
export const metadata = { title: "Desk tent", robots: { index: false, follow: false }, referrer: "no-referrer" as const };

export default async function ScannedTent({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  if (!deskTentCodeValid(code)) notFound();
  const tent = await resolveDeskTent(code);
  if (tent.state === "active" && tent.handle) redirect("/" + encodeURIComponent(tent.handle) + "?tent=" + code);
  if (tent.state !== "unclaimed") return <section className={styles.scan}>
    <ClearDeskActivation code={code} />
    <QrCode size={28} aria-hidden="true" /><h1>This desk tent is unavailable</h1>
    <p>Ask the professional at the desk for their current profile, or find them by name.</p>
    <Link className="button button-outline" href="/">Find a professional</Link>
  </section>;

  const actor = await getCurrentAccount();
  const published = actor && await readDocument("profiles", actor.id);
  const returnTo = encodeURIComponent("/t/" + code);
  return <section className={styles.scan}>
    <QrCode size={28} aria-hidden="true" />
    <h1>Claim your desk tent</h1>
    {!published && <CaptureDeskActivation code={code} />}
    {!actor ? <>
      <p>Connect this printed QR code to your professional profile. Have the private activation code from your kit handy.</p>
      <div className={styles.actions}>
        <Link className="button button-blue" href={"/account?mode=register&returnTo=" + returnTo}>Create an account</Link>
        <Link className="button button-outline" href={"/account?mode=login&returnTo=" + returnTo}>Sign in</Link>
      </div>
    </> : !published ? <>
      <p>Publish your profile as <strong>@{actor.handle}</strong> first. You’ll return here to enter your activation code.</p>
      <Link className="button button-blue" href={"/studio?tent=" + code}>Publish my profile</Link>
    </> : <>
      <p>This tent will send customers to <Link className={styles.link} href={"/" + actor.handle}>@{actor.handle}</Link>, where they can save your contact details and leave a review.</p>
      <TentClaimForm code={code} />
    </>}
  </section>;
}
