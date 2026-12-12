import Link from "next/link";
import { getJobReferrals } from "@/lib/job-referrals";
import { SuggestColleague } from "./job-referral-controls";
import s from "./recommendations.module.css";

export async function JobReferrals({ jobId }: { jobId: string }) {
  const data = await getJobReferrals(jobId);
  if (!data) return null;
  return <>
    {data.open && <section className={s.panel}>
      <h2>Recommend a colleague</h2>
      <p>Your colleague sees the opening and your note first. They choose whether to share their profile and your note with the hiring member.</p>
      {data.options.length ? <SuggestColleague jobId={jobId} people={data.options} /> :
        <p className={s.hint}>No more connections to suggest for this opening. <Link className="text-link" href="/account/network">View my network</Link></p>}
      <Link className="text-link" href="/account/careers/referrals">My introductions</Link>
    </section>}
    {data.owner && <section className={s.panel}><h2>Introductions</h2>
      {!data.introductions.length && <p>Colleagues who accept an introduction will appear here.</p>}
      {data.introductions.map(i => <article id={`referral-${i.id}`} key={i.id} className={s.card}>
        <h3><Link className="text-link" href={`/${i.handle}`}>{i.name}</Link></h3>
        <p>Recommended by {i.referrer}</p>
        {i.note && <blockquote className={s.quote}>{i.note}</blockquote>}
        {i.candidate_note && <p className={s.quote}><b>{i.name}</b> · {i.candidate_note}</p>}
      </article>)}</section>}
  </>;
}
