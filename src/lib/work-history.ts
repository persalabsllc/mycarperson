import { z } from "zod";

export const maximumPositions = 30;
const monthPattern = /^\d{4}-(0[1-9]|1[0-2])$/;

const positionSchema = z.object({
  id: z.uuid(),
  title: z.string().trim().min(1, "Enter a job title.").max(100),
  company: z.string().trim().min(1, "Enter the dealership or employer.").max(120),
  start: z.string().regex(monthPattern, "Choose a start month and year."),
  end: z.union([z.literal(""), z.string().regex(monthPattern, "Choose a valid end month and year.")]),
  current: z.boolean(),
  description: z.string().trim().max(600, "Keep the description to 600 characters."),
}).superRefine((position, ctx) => {
  if (position.current && position.end) {
    ctx.addIssue({ code: "custom", path: ["end"], message: "A current position has no end month." });
  } else if (!position.current && !position.end) {
    ctx.addIssue({ code: "custom", path: ["end"], message: "Choose an end month or mark this as a current position." });
  } else if (position.end && position.end < position.start) {
    ctx.addIssue({ code: "custom", path: ["end"], message: "The end month must be on or after the start month." });
  }
});

export type WorkPosition = z.infer<typeof positionSchema>;
function normalized(value: string) {
  return value.trim().toLowerCase().replace(/\s+/g, " ");
}

export function samePositionIdentity(a: WorkPosition, b: WorkPosition) {
  return a.start === b.start && normalized(a.title) === normalized(b.title) &&
    normalized(a.company) === normalized(b.company);
}

export const workHistorySchema = z.array(positionSchema).max(maximumPositions).superRefine((positions, ctx) => {
  const ids = new Set<string>();
  const entries = new Set<string>();
  positions.forEach((position, index) => {
    const key = JSON.stringify([normalized(position.title), normalized(position.company), position.start, position.end]);
    if (ids.has(position.id) || entries.has(key)) {
      ctx.addIssue({ code: "custom", path: [index, "title"], message: "This position is already listed. Edit the existing entry or remove the duplicate." });
    }
    ids.add(position.id);
    entries.add(key);
  });
});

export type TimelineEntry = { id?: string; title: string; company: string; dates: string; description?: string };
const monthFormatter = new Intl.DateTimeFormat("en-US", { month: "short", year: "numeric", timeZone: "UTC" });

function displayMonth(month: string) {
  return monthPattern.test(month) ? monthFormatter.format(new Date(month + "-01T00:00:00Z")) : "";
}

export function positionDates(position: Pick<WorkPosition, "start" | "end" | "current">) {
  return [displayMonth(position.start), position.current ? "Present" : displayMonth(position.end)].filter(Boolean).join(" – ");
}

export function includesCurrentRole(positions: WorkPosition[], role: string, workplace: string) {
  return positions.some(position => position.current &&
    normalized(position.title) === normalized(role) && normalized(position.company) === normalized(workplace));
}

export function workTimeline(profile: { role: string; dealership: string; workHistory?: WorkPosition[] }): TimelineEntry[] {
  const positions = (profile.workHistory ?? []).filter(row => row.title.trim() && row.company.trim());
  const rows: TimelineEntry[] = [...positions]
    .sort((a, b) => Number(b.current) - Number(a.current) || b.end.localeCompare(a.end) || b.start.localeCompare(a.start))
    .map(position => ({
      id: position.id, title: position.title, company: position.company,
      dates: positionDates(position),
      description: position.description,
    }));
  if (profile.dealership.trim() && !includesCurrentRole(positions, profile.role, profile.dealership)) {
    rows.unshift({ title: profile.role, company: profile.dealership, dates: "Current workplace" });
  }
  return rows;
}
