import { z } from "zod";
import { departments, type JobFields, type ResponseStatus } from "./career-types";

export class CareerError extends Error {}

const uuid = z.uuid();
export function isJobId(value: unknown): value is string {
  return typeof value === "string" && uuid.safeParse(value).success;
}

export function careerText(value: unknown, label: string, min: number, max: number, paragraphs = false) {
  if (typeof value !== "string") throw new CareerError("Check the " + label + " field.");
  const text = value.trim().replace(/\r\n?/g, "\n");
  const controls = paragraphs ? /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u : /[\u0000-\u001f\u007f]/u;
  if (text.length < min || text.length > max || controls.test(text))
    throw new CareerError(`Check ${label}. Use ${min}–${max} characters.`);
  return text;
}

export function parseJob(input: Record<keyof JobFields, unknown>): JobFields {
  const department = departments.find(item => item === input.department);
  if (!department) throw new CareerError("Choose a department.");
  return {
    title: careerText(input.title, "job title", 2, 100),
    dealership: careerText(input.dealership, "dealership or employer", 2, 100),
    department,
    location: careerText(input.location, "location", 2, 100),
    payPlan: careerText(input.payPlan, "pay plan", 4, 600, true),
    schedule: careerText(input.schedule, "schedule", 2, 300, true),
    brands: careerText(input.brands ?? "", "brands", 0, 180),
    description: careerText(input.description, "description", 20, 4000, true),
  };
}

export function parseResponseStatus(value: unknown): ResponseStatus {
  if (value === "submitted" || value === "reviewing" || value === "notSelected") return value;
  throw new CareerError("Choose a valid response status.");
}

export function expectRevision(expected: string, current: string) {
  if (expected !== current) throw new CareerError("This changed in another session. Refresh the page and try again.");
}
