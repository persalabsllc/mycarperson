export const departments = [
  "Sales", "Finance & insurance", "Service", "Parts", "Collision & detail",
  "Office & accounting", "Management", "Other",
] as const;
export type Department = (typeof departments)[number];
export type JobStatus = "open" | "closed";
export type ResponseStatus = "submitted" | "reviewing" | "notSelected";
export type CareerViewer = "guest" | "unpublished" | "member";

export interface JobFields {
  title: string;
  dealership: string;
  department: Department;
  location: string;
  payPlan: string;
  schedule: string;
  brands: string;
  description: string;
}

export interface Job extends JobFields {
  id: string;
  status: JobStatus;
  revision: string;
  createdAt: string;
  updatedAt: string;
  poster: { name: string; handle: string };
}

export interface JobResponse {
  id: string;
  name: string;
  handle: string;
  note: string;
  reply: string;
  status: ResponseStatus;
  revision: string;
  updatedAt: string;
}

export type MyResponse = { job: Job; response: JobResponse };
export type CareerResult = { error?: string; message?: string; jobId?: string };

export interface CareerBoard {
  viewer: CareerViewer;
  jobs: Job[];
  myJobs: Job[];
  myResponses: MyResponse[];
  page: number;
  hasMore: boolean;
}

export interface CareerDetail {
  viewer: CareerViewer | "owner";
  job: Job;
  myResponse: JobResponse | null;
  responseRevision: string;
  responses: JobResponse[];
}
