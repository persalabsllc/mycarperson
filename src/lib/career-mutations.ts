import "server-only";
import { randomUUID } from "node:crypto";
import type { TransactionSql } from "postgres";
import { withWriteTransaction } from "./store";
import type { JobFields, JobStatus, ResponseStatus } from "./career-types";
import { CareerError, careerText, expectRevision, isJobId, parseJob, parseResponseStatus } from "./career-validation";

function validId(id: unknown): asserts id is string {
  if (!isJobId(id)) throw new CareerError("This opening or response is unavailable.");
}

async function assertPublished(tx: TransactionSql, actor: string) {
  const [profile] = await tx`SELECT 1 FROM mcp_records WHERE collection='profiles' AND record_key=${actor}`;
  if (!profile) throw new CareerError("Publish your professional profile to participate in Careers.");
}

async function checkOpenLimit(tx: TransactionSql, actor: string) {
  const [row] = await tx`SELECT count(*)::int AS count FROM mcp_jobs WHERE owner_id=${actor} AND status='open'`;
  if (row.count >= 40) throw new CareerError("Close an existing opening before posting another.");
}

export async function persistJob(actor: string, id: string, revision: string, input: Record<keyof JobFields, unknown>) {
  validId(id);
  const fields = parseJob(input);
  return withWriteTransaction(async tx => {
    await assertPublished(tx, actor);
    const [existing] = await tx<(JobFields & {owner_id: string; revision: string})[]>`
      SELECT owner_id,revision,title,dealership,department,location,pay_plan AS "payPlan",schedule,brands,description
      FROM mcp_jobs WHERE id=${id}`;
    if (existing) {
      if (existing.owner_id !== actor) throw new CareerError("You can only edit your own openings.");
      const changed = (Object.keys(fields) as (keyof JobFields)[]).some(key => fields[key] !== existing[key]);
      if (!changed) return id;
      expectRevision(revision, existing.revision);
      await tx`UPDATE mcp_jobs SET title=${fields.title},dealership=${fields.dealership},department=${fields.department},
        location=${fields.location},pay_plan=${fields.payPlan},schedule=${fields.schedule},brands=${fields.brands},
        description=${fields.description},revision=${randomUUID()},updated_at=now()
        WHERE id=${id} AND owner_id=${actor}`;
    } else {
      if (revision) throw new CareerError("This opening is unavailable.");
      await checkOpenLimit(tx, actor);
      const [recent] = await tx`SELECT count(*)::int AS count FROM mcp_jobs
        WHERE owner_id=${actor} AND created_at > now()-interval '24 hours'`;
      if (recent.count >= 10) throw new CareerError("You've posted 10 openings in the past day. Try again later.");
      await tx`INSERT INTO mcp_jobs(id,owner_id,title,dealership,department,location,pay_plan,schedule,brands,description,revision)
        VALUES (${id},${actor},${fields.title},${fields.dealership},${fields.department},${fields.location},
          ${fields.payPlan},${fields.schedule},${fields.brands},${fields.description},${randomUUID()})`;
    }
    return id;
  });
}

export async function setJobStatus(actor: string, id: string, revision: string, status: string) {
  validId(id);
  if (status !== "open" && status !== "closed") throw new CareerError("Choose a valid opening status.");
  await withWriteTransaction(async tx => {
    await assertPublished(tx, actor);
    const [job] = await tx<{status: JobStatus; revision: string}[]>`SELECT status, revision FROM mcp_jobs
      WHERE id=${id} AND owner_id=${actor}`;
    if (!job) throw new CareerError("You can only manage your own openings.");
    if (job.status === status) return;
    expectRevision(revision, job.revision);
    if (status === "open") await checkOpenLimit(tx, actor);
    await tx`UPDATE mcp_jobs SET status=${status}, revision=${randomUUID()}, updated_at=now() WHERE id=${id} AND owner_id=${actor}`;
  });
}

export async function submitJobResponse(actor: string, id: string, revision: string, input: unknown) {
  validId(id);
  const note = careerText(input, "your note", 10, 3000, true);
  await withWriteTransaction(async tx => {
    await assertPublished(tx, actor);
    const [job] = await tx<{owner_id: string; status: JobStatus}[]>`SELECT j.owner_id,j.status FROM mcp_jobs j
      JOIN mcp_records p ON p.collection='profiles' AND p.record_key=j.owner_id WHERE j.id=${id}`;
    if (!job || job.status !== "open") throw new CareerError("This opening is no longer accepting responses.");
    if (job.owner_id === actor) throw new CareerError("You posted this opening.");
    const [existing] = await tx<{note: string; revision: string; status: ResponseStatus | "withdrawn"}[]>`
      SELECT note,revision,status FROM mcp_job_responses WHERE job_id=${id} AND applicant_id=${actor}`;
    if (existing) {
      if (existing.note === note && existing.status !== "withdrawn") return;
      expectRevision(revision, existing.revision);
      const status = existing.status === "withdrawn" ? "submitted" : existing.status;
      await tx`UPDATE mcp_job_responses SET created_at=CASE WHEN status='withdrawn' THEN now() ELSE created_at END,
        note=${note},status=${status},revision=${randomUUID()},updated_at=now()
        WHERE job_id=${id} AND applicant_id=${actor}`;
    } else {
      expectRevision(revision, "");
      const [recent] = await tx`SELECT count(*)::int AS count FROM mcp_job_responses
        WHERE applicant_id=${actor} AND created_at > now()-interval '24 hours'`;
      if (recent.count >= 50) throw new CareerError("You've responded to 50 openings in the past day. Try again later.");
      await tx`INSERT INTO mcp_job_responses(id,job_id,applicant_id,note,revision)
        VALUES (${randomUUID()},${id},${actor},${note},${randomUUID()})`;
    }
  });
}

export async function removeJobResponse(actor: string, id: string, revision: string) {
  validId(id);
  await withWriteTransaction(async tx => {
    const [response] = await tx<{revision: string; status: string}[]>`SELECT revision,status FROM mcp_job_responses
      WHERE job_id=${id} AND applicant_id=${actor}`;
    if (!response || response.status === "withdrawn") return;
    expectRevision(revision, response.revision);
    await tx`UPDATE mcp_job_responses SET note='',reply='',status='withdrawn',hiring_updated_at=NULL,revision=${randomUUID()},updated_at=now()
      WHERE job_id=${id} AND applicant_id=${actor}`;
  });
}

export async function updateJobResponse(actor: string, jobId: string, responseId: string, revision: string, statusInput: unknown, replyInput?: unknown) {
  validId(jobId);
  validId(responseId);
  const status = parseResponseStatus(statusInput);
  const reply = replyInput == null ? undefined : careerText(replyInput, "reply", 0, 2000, true);
  await withWriteTransaction(async tx => {
    await assertPublished(tx, actor);
    const [response] = await tx<{status: ResponseStatus; revision: string; reply: string}[]>`
      SELECT r.status,r.revision,r.reply FROM mcp_job_responses r JOIN mcp_jobs j ON j.id=r.job_id
      WHERE r.id=${responseId} AND r.job_id=${jobId} AND j.owner_id=${actor} AND r.status<>'withdrawn'`;
    if (!response) throw new CareerError("This response is unavailable.");
    const nextReply = reply ?? response.reply;
    if (status === response.status && nextReply === response.reply) return;
    expectRevision(revision, response.revision);
    await tx`UPDATE mcp_job_responses SET status=${status},reply=${nextReply},hiring_updated_at=now(),revision=${randomUUID()},updated_at=now()
      WHERE id=${responseId} AND job_id=${jobId}`;
  });
}
