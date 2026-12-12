export const pilotSize = 20;

export function pilotCohort(raw?: string): { handles: string[] | null; invalid: boolean } {
  if (raw === undefined || !raw.trim()) return { handles: null, invalid: false };
  const handles = [...new Set(raw.split(",").map(value => value.trim().toLowerCase()))];
  const invalid = handles.length > pilotSize || handles.some(handle =>
    handle.length < 3 || handle.length > 50 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(handle));
  return invalid ? { handles: [], invalid: true } : { handles, invalid: false };
}
