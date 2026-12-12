export type RecommendationStatus = "pending" | "submitted" | "cancelled" | "declined" | "withdrawn" | "expired";
export type RecommendationAction = "cancel" | "decline" | "submit" | "withdraw" | "show" | "hide";
export type RecommendationResult = { error?: string; message?: string; path?: string };

export type PublicRecommendation = {
  id: string;
  jobId: string;
  name: string;
  role: string;
  memberHandle: string | null;
  text: string;
};
export type RecommendationItem = {
  id: string; jobId: string; jobTitle: string; company: string; jobDates: string;
  ownerName: string; ownerHandle: string; recipientName: string; recipientHandle: string | null;
  status: RecommendationStatus; visible: boolean; decided: boolean; attached: boolean; revision: string;
  response: PublicRecommendation | null;
};
export type RecommendationDashboard = {
  viewer: "guest" | "unpublished" | "published";
  jobs: { id: string; title: string; company: string; dates: string }[];
  contacts: { handle: string; name: string }[];
  outgoing: RecommendationItem[];
  incoming: RecommendationItem[];
};
export type ExternalInvitation = { ownerName: string; jobTitle: string; company: string; jobDates: string; revision: string };
