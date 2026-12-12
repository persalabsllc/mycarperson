export class ReferralError extends Error {}
export type ReferralDecision = "accept" | "decline" | "cancel" | "withdraw";
export type ReferralState = "pending" | "introduced" | "declined" | "cancelled" | "withdrawn";

export type ReferralSnapshot = {
  candidate_id: string;
  referrer_id: string;
  revision: string;
  state: ReferralState;
  available: boolean;
};

export function nextReferralState(row: ReferralSnapshot, actor: string, revision: string, decision: ReferralDecision): ReferralState {
  const authorized = decision === "cancel" ? row.referrer_id : row.candidate_id;
  if (authorized !== actor || row.revision !== revision) throw new ReferralError("This suggestion has changed. Refresh to see its status.");
  const required = decision === "withdraw" ? "introduced" : "pending";
  if (row.state !== required) throw new ReferralError("This suggestion is already settled.");
  if (decision === "accept" && !row.available) throw new ReferralError("The job or connection is no longer available.");
  const outcomes = { accept: "introduced", decline: "declined", cancel: "cancelled", withdraw: "withdrawn" } as const;
  return outcomes[decision];
}
