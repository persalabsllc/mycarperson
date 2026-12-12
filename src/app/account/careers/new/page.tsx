import { randomUUID } from "node:crypto";
import { getCareerViewer } from "@/lib/careers";
import { BackToCareers, CareerGate, careersPath } from "@/components/career-ui";
import { JobEditor } from "@/components/career-forms";
import styles from "@/components/careers.module.css";

export const metadata = { title: "Post an opening", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function NewOpeningPage() {
  const data = await getCareerViewer();
  return <div className={`page-width inner-page ${styles.narrow}`}>
    <BackToCareers />
    <header className={styles.heading}><h1>Post an opening</h1>
      <p>Give automotive professionals the pay plan, schedule and details they need to decide if the role fits.</p>
    </header>
    {data.viewer === "member" ? <>
      <p className={styles.notice}>Your opening will have a public link and appear in your connections’ feed. Applicants respond to you privately.</p>
      <JobEditor jobId={randomUUID()} dealership={data.dealership} location={data.location} />
    </> : <CareerGate viewer={data.viewer} path={careersPath + "/new"} purpose="to post an opening" />}
  </div>;
}
