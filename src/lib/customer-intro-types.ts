export const contactMethods = { email: "Email", call: "Phone call", text: "Text message" } as const;
export const introStatuses = { new: "New", contacted: "Contacted", resolved: "Resolved" } as const;
export type IntroStatus = keyof typeof introStatuses;
export type IntroFields = { name: string; method: keyof typeof contactMethods; contact: string; need: string };
export type CustomerIntro = IntroFields & { id: string; revision: string; status: IntroStatus; createdAt: string };
export type IntroResult = { error?: string; sent?: boolean; message?: string };
