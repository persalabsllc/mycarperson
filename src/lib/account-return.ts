import { draftSchema } from "./draft";

export function accountReturnPath(value: unknown) {
  if (value === "/account/network") return value;
  if (typeof value !== "string" || !value.startsWith("/")) return null;
  const handle = value.slice(1);
  const parsed = draftSchema.shape.slug.safeParse(handle);
  if (!parsed.success || parsed.data !== handle) return null;
  return "/" + parsed.data;
}
