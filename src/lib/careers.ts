import "server-only";
import type { Sql, TransactionSql } from "postgres";
import { getCurrentAccount } from "./auth";
import { database } from "./database";
import type { CareerBoard, CareerDetail, CareerViewer, Job, JobFields, JobResponse, JobStatus, ResponseStatus } from "./career-types";
import { isJobId } from "./career-validation";

export type { CareerBoard, CareerDetail, Job, JobFields, JobResponse } from "./career-types";

type JobRow = JobFields & {
  id: string; status: JobStatus; revision: string; createdAt: Date; updatedAt: Date;
  posterName: string; posterHandle: string;
};
type ResponseRow = {
  responseId: string; applicantName: string; applicantHandle: string; note: string; reply: string;
  responseStatus: ResponseStatus | "withdrawn"; responseRevision: string; responseUpdatedAt: Date;
};

function jobColumns(sql: Sql | TransactionSql) {
  return sql`j.id, j.title, j.dealership, j.department, j.location, j.pay_plan AS "payPlan", j.schedule,
    j.brands, j.description, j.status, j.revision, j.created_at AS "createdAt", j.updated_at AS "updatedAt",
    p.document->'draft'->>'name' AS "posterName", p.document->>'handle' AS "posterHandle"`;
}
function responseColumns(sql: Sql | TransactionSql) {
  return sql`r.id AS "responseId", r.note, r.reply, r.status AS "responseStatus",
    r.revision AS "responseRevision", r.updated_at AS "responseUpdatedAt",
    a.document->'draft'->>'name' AS "applicantName", a.document->>'handle' AS "applicantHandle"`;
}

function toJob(row: JobRow): Job {
  return {
    id: row.id, status: row.status, title: row.title, dealership: row.dealership, department: row.department,
    location: row.location, payPlan: row.payPlan, schedule: row.schedule, brands: row.brands, description: row.description,
    createdAt: row.createdAt.toISOString(), updatedAt: row.updatedAt.toISOString(), revision: row.revision,
    poster: { name: row.posterName, handle: row.posterHandle },
  };
}

function toActiveResponse(row: ResponseRow): JobResponse {
  if (row.responseStatus === "withdrawn") throw new Error("Inactive response.");
  return {
    id: row.responseId, name: row.applicantName, handle: row.applicantHandle, note: row.note, reply: row.reply,
    status: row.responseStatus, revision: row.responseRevision, updatedAt: row.responseUpdatedAt.toISOString(),
  };
}

async function viewerContext() {
  const account = await getCurrentAccount();
  if (!account) return { id: null, viewer: "guest" as const, dealership: "", location: "" };
  const sql = await database();
  const [profile] = await sql<{ dealership: string; location: string }[]>`
    SELECT document->'draft'->>'dealership' AS dealership,
      concat_ws(', ',document->'draft'->>'city',document->'draft'->>'state') AS location
    FROM mcp_records WHERE collection='profiles' AND record_key=${account.id}`;
  const viewer: CareerViewer = profile ? "member" : "unpublished";
  return { id: account.id, viewer, dealership: profile?.dealership ?? "", location: profile?.location ?? "" };
}

export async function getCareerViewer() {
  const { viewer, dealership, location } = await viewerContext();
  return { viewer, dealership, location };
}

export async function getCareerBoard(filters: {query?: string; department?: string; location?: string; page?: number} = {}): Promise<CareerBoard> {
  const actor = await viewerContext();
  const page = Math.max(1, Math.min(100000, Math.trunc(Number(filters.page) || 1)));
  const result: CareerBoard = { viewer: actor.viewer, page, hasMore: false, jobs: [], myJobs: [], myResponses: [] };
  if (!actor.id) return result;
  const filter = (part?: string) => (part || "").slice(0, 160).replace(/\u0000/g, "").trim();
  const query = filter(filters.query), department = filter(filters.department), location = filter(filters.location);
  const sql = await database();
  const from = sql`FROM mcp_jobs j JOIN mcp_records p ON p.collection='profiles' AND p.record_key=j.owner_id`;
  const [open, mine, responses] = await Promise.all([
    sql<JobRow[]>`SELECT ${jobColumns(sql)} ${from}
      WHERE j.status='open' AND (${department}::text = '' OR j.department=${department})
        AND strpos(lower(j.location),lower(${location}))>0
        AND strpos(lower(concat_ws(' ',j.title,j.dealership,j.department,j.location,j.brands,j.description)),lower(${query}))>0
      ORDER BY j.created_at DESC,j.id LIMIT 21 OFFSET ${(page - 1) * 20}`,
    sql<JobRow[]>`SELECT ${jobColumns(sql)} ${from} WHERE j.owner_id=${actor.id} ORDER BY j.created_at DESC,j.id`,
    sql<(JobRow & ResponseRow)[]>`SELECT ${jobColumns(sql)}, ${responseColumns(sql)} ${from}
      JOIN mcp_job_responses r ON r.job_id=j.id
      JOIN mcp_records a ON a.collection='profiles' AND a.record_key=r.applicant_id
      WHERE r.applicant_id=${actor.id} AND r.status<>'withdrawn' ORDER BY r.updated_at DESC,r.id`,
  ]);
  return { ...result, jobs: open.slice(0, 20).map(toJob), hasMore: open.length > 20, myJobs: mine.map(toJob),
    myResponses: responses.map(row => ({job: toJob(row), response: toActiveResponse(row)})) };
}

export async function getCareerDetail(id: string): Promise<CareerDetail | null> {
  if (!isJobId(id)) return null;
  const [actor, sql] = await Promise.all([viewerContext(), database()]);
  const [row] = await sql<(JobRow & {ownerId: string})[]>`SELECT ${jobColumns(sql)}, j.owner_id AS "ownerId"
    FROM mcp_jobs j JOIN mcp_records p ON p.collection='profiles' AND p.record_key=j.owner_id WHERE j.id=${id}`;
  if (!row) return null;
  const owner = actor.id === row.ownerId;
  const detail: CareerDetail = { job: toJob(row), viewer: owner ? "owner" : actor.viewer, responses: [], myResponse: null, responseRevision: "" };
  if (!actor.id) return detail;
  const from = sql`FROM mcp_job_responses r JOIN mcp_jobs j ON j.id=r.job_id
    JOIN mcp_records a ON a.collection='profiles' AND a.record_key=r.applicant_id`;
  if (owner) {
    const responses = await sql<ResponseRow[]>`SELECT ${responseColumns(sql)} ${from}
      WHERE r.job_id=${id} AND j.owner_id=${actor.id} AND r.status<>'withdrawn' ORDER BY r.updated_at DESC,r.id`;
    detail.responses = responses.map(toActiveResponse);
  } else {
    const [response] = await sql<ResponseRow[]>`SELECT ${responseColumns(sql)} ${from}
      WHERE r.job_id=${id} AND r.applicant_id=${actor.id}`;
    if (response) {
      detail.responseRevision = response.responseRevision;
      if (response.responseStatus !== "withdrawn") detail.myResponse = toActiveResponse(response);
    }
  }
  return detail;
}
