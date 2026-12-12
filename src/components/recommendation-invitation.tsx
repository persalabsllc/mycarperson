"use client";

import { useEffect, useState } from "react";
import { getExternalInvitation } from "@/app/account/recommendations/actions";
import { RecommendationDecision, WriteRecommendation } from "./recommendation-forms";
import styles from "./recommendations.module.css";

type Invitation = NonNullable<Awaited<ReturnType<typeof getExternalInvitation>>>;
type View =
  | { kind: "loading" | "closed" | "error" }
  | { kind: "withdraw"; secret: string }
  | { kind: "write"; secret: string; invitation: Invitation };

export function RecommendationInvitation({ id }: { id: string }) {
  const [view, setView] = useState<View>({ kind: "loading" });
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let active = true;
    let generation = 0;
    async function open() {
      const iteration = ++generation;
      const fragment = window.location.hash.slice(1);
      if (fragment.startsWith("withdraw.") && /^[\w-]{43}$/.test(fragment.slice(9))) {
        setView({ kind: "withdraw", secret: fragment.slice(9) });
        return;
      }
      if (!/^[\w-]{43}$/.test(fragment)) {
        setView({ kind: "closed" });
        return;
      }
      setView({ kind: "loading" });
      try {
        const invitation = await getExternalInvitation(id, fragment);
        if (active && iteration === generation) setView(invitation ? { kind: "write", secret: fragment, invitation } : { kind: "closed" });
      } catch {
        if (active && iteration === generation) setView({ kind: "error" });
      }
    }
    void open();
    window.addEventListener("hashchange", open);
    return () => { active = false; window.removeEventListener("hashchange", open); };
  }, [id, retry]);
  if (view.kind === "loading") return <p role="status">Opening invitation…</p>;
  if (view.kind === "error") return <><h1>Couldn’t open your invitation</h1><button className="button button-outline" onClick={() => setRetry(n => n + 1)}>Try again</button></>;
  if (view.kind === "withdraw") return <>
    <h1>Withdraw your recommendation</h1>
    <p className={styles.intro}>You can remove your recommendation, including any copy on the member’s public profile, using this private link.</p>
    <RecommendationDecision id={id} secret={view.secret} decision="withdraw" label="Withdraw recommendation" />
  </>;
  if (view.kind !== "write") return <><h1>Invitation unavailable</h1>
    <p className={styles.intro}>Open the full private link from your colleague. If it has expired or was already answered, ask them about the request.</p>
  </>;
  const { ownerName, jobTitle, company, jobDates, revision } = view.invitation;
  return <>
    <h1>Recommend {ownerName}</h1>
    <p className={styles.intro}>{ownerName} would like a recommendation for their work as <strong>{jobTitle}</strong> at <strong>{company}</strong>{jobDates && <> ({jobDates})</>}.</p>
    <WriteRecommendation id={id} revision={revision} ownerName={ownerName} secret={view.secret} />
  </>;
}
