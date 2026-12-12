import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { referralInbox, type ReferralSummary } from "@/lib/job-referrals";
import { ReferralControls } from "@/components/job-referral-controls";
import s from "@/components/recommendations.module.css";

export const dynamic = "force-dynamic";
export const metadata = { title: "My introductions", robots: { index: false, follow: false } };

function Suggestion({ item }: { item: ReferralSummary }) {
  const statuses = { pending: item.available ? "Awaiting decision" : "Unavailable", introduced: "Introduced", declined: "Closed", withdrawn: "Withdrawn", cancelled: "Cancelled" };
  return <article id={`referral-${item.id}`} className={s.card}>
    <div className={s.cardTop}><div><h3><Link className="text-link" href={`/account/careers/${item.job_id}`}>{item.title}</Link></h3>
      <p>{item.dealership}</p></div><span className={s.status}>{statuses[item.state]}</span></div>
    <p>{item.incoming ? "Suggested by" : "Suggested to"} {item.name}</p>
    {item.note && <blockquote className={s.quote}>{item.note}</blockquote>}
    {item.state === "pending" && <div className={s.decision}>
      {item.incoming && item.available && <p className={s.intro}>Accept to share your public profile, your colleague’s recommendation and any note below with the hiring member.</p>}
      <ReferralControls id={item.id} revision={item.revision} actions={item.incoming ? (item.available ? ["accept","decline"] : ["decline"]) : ["cancel"]} />
    </div>}
    {item.incoming && item.state === "introduced" && <div className={s.decision}><ReferralControls id={item.id} revision={item.revision} actions={["withdraw"]} /></div>}
  </article>;
}

export default async function IntroductionsPage() {
  const items = await referralInbox();
  return <div className={`page-width inner-page ${s.page}`}>
    <Link href="/account/careers" className={`text-link ${s.back}`}><ArrowLeft size={15} /> Careers</Link>
    <header className={s.heading}><h1>My introductions</h1><p>See openings a connection has in mind for you, and follow up on colleagues you’ve recommended.</p></header>
    {!items ? <Link className="button button-blue compact" href="/account?mode=login&returnTo=%2Faccount%2Fcareers%2Freferrals">Sign in to see introductions</Link> :
      [true,false].map(incoming => <section key={String(incoming)} className={s.section}>
        <h2>{incoming ? "Suggested to you" : "Your suggestions"}</h2>
        {items.filter(item => item.incoming === incoming).map(item => <Suggestion key={item.id} item={item} />)}
        {!items.some(item => item.incoming === incoming) && <p className={s.hint}>
          {incoming ? "When a connection recommends you for a job, you’ll see it here." : "Open a job in Careers to recommend someone you’ve worked with."}</p>}
      </section>)}
  </div>;
}
