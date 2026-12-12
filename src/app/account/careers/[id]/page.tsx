import { cache } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Banknote, Building2, Clock3, MapPin, Tags } from "lucide-react";
import { getCareerDetail } from "@/lib/careers";
import { BackToCareers, CareerGate, JobDate, ResponseStatusTag, careersPath } from "@/components/career-ui";
import { JobEditor, JobStatusForm, PublicJobLink, RespondForm, ReviewResponse } from "@/components/career-forms";
import { JobReferrals } from "@/components/job-referrals";
import { getRoomChoices } from "@/lib/break-rooms";
import { ShareInRoom } from "@/components/break-room-controls";
import { ShareJobToNetwork } from "@/components/feed-actions";
import styles from "@/components/careers.module.css";

export const dynamic = "force-dynamic";
const readDetail = cache(getCareerDetail);

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ edit?: string }> };
export async function generateMetadata({ params }: Props) {
  const { id } = await params;
  const data = await readDetail(id);
  if (!data) return { title: "Opening unavailable", robots: { index: false } };
  const { job } = data;
  return { title: job.title + " at " + job.dealership, description: job.department + " · " + job.location + " · " + job.payPlan.slice(0, 140) };
}

export default async function JobPage({ params, searchParams }: Props) {
  const { id } = await params;
  const [data, query] = await Promise.all([readDetail(id), searchParams]);
  if (!data) notFound();
  const { job, viewer, myResponse, responses } = data;
  const path = careersPath + "/" + job.id;
  if (viewer === "owner" && query.edit === "1") {
    return <div className={`page-width inner-page ${styles.narrow}`}>
      <BackToCareers /><header className={styles.heading}><h1>Edit opening</h1><p>{job.title} at {job.dealership}</p></header>
      <JobEditor key={job.revision} job={job} jobId={job.id} />
    </div>;
  }
  return <div className={`page-width inner-page ${styles.page}`}>
    <BackToCareers />
    <header className={styles.banner}>
      <div><div className={styles.heroMeta}><span>{job.department}</span><span>{job.status === "open" ? "Open for responses" : "Closed"}</span></div>
        <h1>{job.title}</h1>
        <div className={styles.where}><span><Building2 size={16} />{job.dealership}</span><span><MapPin size={16}/>{job.location}</span></div>
      </div>
      {viewer === "owner" ? <a className="button button-lime compact" href="#responses">Review responses</a> :
        (job.status === "open" || myResponse) && <a className="button button-lime compact" href="#my-response">
          {myResponse ? "View my response" : "Respond to opening"}
        </a>}
    </header>
    <div className={styles.detailLayout}>
      <div className={styles.story}>
        <section className={styles.section}><h2>Role details</h2>
          <dl className={styles.specs}>
            <div><dt><Banknote size={18} />Pay plan</dt><dd>{job.payPlan}</dd></div>
            <div><dt><Clock3 size={18} />Schedule</dt><dd>{job.schedule}</dd></div>
            {job.brands && <div><dt><Tags size={18}/>Brands</dt><dd>{job.brands}</dd></div>}
          </dl>
          <h3>About the role</h3><p className={styles.prose}>{job.description}</p>
        </section>
        {viewer === "owner" ? <section className={styles.section} id="responses">
          <h2>Applicant responses <span className={styles.count}>{responses.length}</span></h2>
          {responses.length === 0 ? <p className={styles.muted}>When someone responds, you’ll see their introduction here.</p> :
            responses.map(response => <article id={`response-${response.id}`} className={styles.applicant} key={response.id}>
              <div className={styles.sectionTitle}><h3><Link className={styles.simpleLink} href={"/" + response.handle}>{response.name}</Link></h3>
                <ResponseStatusTag status={response.status} /></div>
              <p className={styles.prose}>{response.note}</p>
              <ReviewResponse key={response.revision} jobId={id} response={response} />
            </article>)}
        </section> : <section className={styles.section} id="my-response">
          <div className={styles.sectionTitle}><h2>{myResponse ? "Your response" : job.status === "closed" ? "Responses closed" : "Respond privately"}</h2>
            {myResponse && <ResponseStatusTag status={myResponse.status} />}</div>
          {job.status === "closed" && <p className={styles.muted}>The hiring team has closed this opening to new responses.</p>}
          {myResponse?.reply && <div className={styles.privateReply}><strong>Reply from {job.poster.name}</strong><p className={styles.prose}>{myResponse.reply}</p></div>}
          {myResponse && job.status === "closed" && <p className={styles.prose}>{myResponse.note}</p>}
          {viewer === "member" ? <>
            {job.status === "open" && <p className={styles.helper}>Only you and {job.poster.name} can see your introduction and replies. Your professional profile is included.</p>}
            <RespondForm key={data.responseRevision} job={job} response={myResponse} revision={data.responseRevision} />
          </> : job.status === "open" && <CareerGate viewer={viewer} path={path} purpose="to respond to this opening" />}
        </section>}
        {(viewer === "member" || viewer === "owner") && <JobReferrals jobId={id} />}
      </div>
      <aside className={styles.aside}>
        <section className={styles.sideCard}><h2>Hiring contact</h2>
          <Link href={"/" + job.poster.handle} className={styles.simpleLink}>{job.poster.name}</Link>
          <p className={styles.date}>Posted <JobDate date={job.createdAt} /></p>
          <PublicJobLink id={job.id} title={job.title + " at " + job.dealership} />
          {viewer === "member" && job.status === "open" && <ShareJobToNetwork jobId={id} />}
          {(viewer === "member" || viewer === "owner") && job.status === "open" &&
            <ShareInRoom rooms={await getRoomChoices()} kind="job" id={id} />}
        </section>
        {viewer === "owner" && <section className={styles.sideCard}><h2>Manage opening</h2>
          <p className={styles.muted}>{job.status === "open" ? "Your connections can see this opening in Across the Lot." : "Reopen this role when you’re ready to hear from applicants."}</p>
          <div className={styles.actions}>
            <Link className="button button-dark compact" href={path + "?edit=1"}>Edit opening</Link>
            <JobStatusForm job={job} />
          </div>
        </section>}
      </aside>
    </div>
  </div>;
}
