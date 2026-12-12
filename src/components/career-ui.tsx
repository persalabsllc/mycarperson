import Link from "next/link";
import { ArrowLeft, ArrowUpRight, Clock3, MapPin, Banknote } from "lucide-react";
import type { CareerViewer, Job, ResponseStatus } from "@/lib/career-types";
import styles from "./careers.module.css";

export const careersPath = "/account/careers";
export function careerLogin(path: string) {
  return "/account?mode=login&returnTo=" + encodeURIComponent(path);
}

const statusNames: Record<ResponseStatus, string> = {
  submitted: "Submitted", reviewing: "In review", notSelected: "Not selected",
};

export function ResponseStatusTag({ status }: { status: ResponseStatus }) {
  return <span className={styles.tag}>{statusNames[status]}</span>;
}

export function JobDate({ date }: { date: string }) {
  return <time dateTime={date}>{new Intl.DateTimeFormat("en-US", {
    month: "short", day: "numeric", year: "numeric", timeZone: "UTC",
  }).format(new Date(date))}</time>;
}

export function BackToCareers() {
  return <Link className={styles.back} href={careersPath}><ArrowLeft size={16} /> Careers</Link>;
}

export function CareerGate({ viewer, path, purpose }: { viewer: Exclude<CareerViewer, "member">; path: string; purpose: string }) {
  const signedIn = viewer === "unpublished";
  return <div className={styles.gate}>
    <p>{signedIn ? "Publish your professional profile" : "Sign in to your account"} {purpose}.</p>
    <Link className="button button-blue compact" href={signedIn ? "/studio" : careerLogin(path)}>
      {signedIn ? "Open profile studio" : "Sign in"}
    </Link>
  </div>;
}

export function JobCard({ job, children }: { job: Job; children?: React.ReactNode }) {
  const url = careersPath + "/" + job.id;
  return <article className={styles.card}>
    <div className={styles.cardTop}>
      <span className={styles.department}>{job.department}</span>
      <span className={styles.date}>{job.status === "closed" ? "Closed" : <>Posted <JobDate date={job.createdAt} /></>}</span>
    </div>
    <h3><Link href={url}>{job.title}<ArrowUpRight aria-hidden="true" size={19} /></Link></h3>
    <p className={styles.store}>{job.dealership}</p>
    <div className={styles.facts}>
      <span><MapPin size={16} aria-hidden="true" /><span className="sr-only">Location</span><span className={styles.factValue}>{job.location}</span></span>
      <span><Banknote size={16} aria-hidden="true" /><span className="sr-only">Pay plan</span><span className={styles.factValue}>{job.payPlan}</span></span>
      <span><Clock3 size={16} aria-hidden="true" /><span className="sr-only">Schedule</span><span className={styles.factValue}>{job.schedule}</span></span>
    </div>
    {children && <div className={styles.extra}>{children}</div>}
  </article>;
}
