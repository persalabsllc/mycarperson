import Link from "next/link";
import { Plus, Search, ChevronLeft, ChevronRight } from "lucide-react";
import { getCareerBoard } from "@/lib/careers";
import { pendingIntroCount } from "@/lib/job-referrals";
import { departments } from "@/lib/career-types";
import { CareerGate, JobCard, ResponseStatusTag, careersPath } from "@/components/career-ui";
import styles from "@/components/careers.module.css";

export const metadata = { title: "Careers", robots: { index: false, follow: true } };
export const dynamic = "force-dynamic";

type Search = Record<string, string | string[] | undefined>;
function param(value: string | string[] | undefined) {
  return typeof value === "string" ? value.trim() : "";
}

export default async function CareersPage({ searchParams }: { searchParams: Promise<Search> }) {
  const params = await searchParams;
  const query = param(params.q).slice(0, 100);
  const location = param(params.location).slice(0, 100);
  const department = departments.find(value => value === params.department) ?? "";
  const page = Number(param(params.page)) || 1;
  const [data, pendingReferrals] = await Promise.all([
    getCareerBoard({ query, location, department, page }), pendingIntroCount(),
  ]);
  const view = params.view === "mine" || params.view === "responses" ? params.view : "openings";
  const privateView = view !== "openings";
  const hasFilters = Boolean(query || location || department);
  const newJob = careersPath + "/new";
  const tabs = [
    { view: "openings", label: "Openings", href: careersPath },
    { view: "mine", label: "My openings", href: careersPath + "?view=mine" },
    { view: "responses", label: "My responses", href: careersPath + "?view=responses" },
    { view: "referrals", label: "Referrals", href: careersPath + "/referrals" },
  ];
  function pageLink(nextPage: number) {
    const search = new URLSearchParams();
    if (query) search.set("q", query);
    if (location) search.set("location", location);
    if (department) search.set("department", department);
    search.set("page", String(nextPage));
    return careersPath + "?" + search;
  }

  return <div className={`page-width inner-page ${styles.page}`}>
    <header className={styles.banner}>
      <div><h1>Careers</h1><p>Explore openings across the dealership, from the showroom to the service drive.</p></div>
      <Link href={newJob} className="button button-lime compact"><Plus size={17} />Post an opening</Link>
    </header>
    <nav aria-label="Careers" className={styles.tabs}>
      {tabs.filter(tab => data.viewer === "member" || tab.view === "openings" || tab.view === view).map(tab =>
        <Link key={tab.view} href={tab.href} aria-current={tab.view === view ? "page" : undefined}>{tab.label}
          {tab.view === "referrals" && pendingReferrals > 0 && <span className={styles.tabCount}>{pendingReferrals} to review</span>}
        </Link>)}
    </nav>
    {view === "openings" && data.viewer === "guest" && <CareerGate viewer="guest" path={careersPath} purpose="to browse open roles" />}
    {view === "openings" && data.viewer !== "guest" && <>
      <form action={careersPath} className={styles.filters}>
        <label>Role or dealership<input type="search" name="q" defaultValue={query} maxLength={100} placeholder="e.g. Service advisor" /></label>
        <label>Department<select name="department" defaultValue={department}><option value="">All departments</option>{departments.map(value =>
          <option key={value}>{value}</option>)}</select></label>
        <label>Location<input name="location" defaultValue={location} maxLength={100} placeholder="City or state" /></label>
        <button type="submit" className="button button-dark compact"><Search size={16} />Search</button>
      </form>
      <div className={styles.sectionTitle}><h2>{hasFilters ? "Matching openings" : "Open roles"}</h2>
        {hasFilters && <Link href={careersPath} className={styles.simpleLink}>Clear filters</Link>}
      </div>
      {data.jobs.length > 0 ? <div className={styles.grid}>{data.jobs.map(job => <JobCard key={job.id} job={job} />)}</div> :
        <div className={styles.empty}>{hasFilters ? "No openings match these filters. Try another department or location." :
          data.page > 1 ? "There are no openings on this page." : "No openings yet. Hiring someone for your team? Post the first role."}</div>}
      {(data.page > 1 || data.hasMore) && <nav aria-label="Job board pages" className={styles.pager}>
        {data.page > 1 && <Link href={pageLink(data.page - 1)}><ChevronLeft size={16} />Previous</Link>}
        <span>Page {data.page}</span>{data.hasMore && <Link href={pageLink(data.page + 1)}>Next<ChevronRight size={16} /></Link>}
      </nav>}
    </>}
    {privateView && data.viewer !== "member" && <CareerGate viewer={data.viewer} path={careersPath + "?view=" + view} purpose="to manage your openings and responses" />}
    {view === "mine" && data.viewer === "member" && <>
      <div className={styles.sectionTitle}><h2>My openings</h2></div>
      {data.myJobs.length ? <div className={styles.grid}>{data.myJobs.map(job => <JobCard job={job} key={job.id}>
        <Link className={styles.simpleLink} href={careersPath + "/" + job.id}>Manage opening and responses</Link>
      </JobCard>)}</div> : <p className={styles.empty}>You haven’t posted an opening yet. <Link href={newJob}>Post an opening</Link></p>}
    </>}
    {view === "responses" && data.viewer === "member" && <>
      <div className={styles.sectionTitle}><h2>My responses</h2></div>
      {data.myResponses.length ? <div className={styles.grid}>{data.myResponses.map(({ job, response }) =>
        <JobCard key={job.id} job={job}><ResponseStatusTag status={response.status} />
          {response.reply && <p className={styles.reply}><strong>Reply from {job.poster.name}</strong><br/>{response.reply}</p>}
          <Link className={styles.simpleLink} href={careersPath + "/" + job.id + "#my-response"}>View my response</Link>
        </JobCard>)}</div> : <p className={styles.empty}>Your private responses and replies from hiring teams will appear here. <Link href={careersPath}>Explore openings</Link></p>}
    </>}
  </div>;
}
