export type DeskAddress = {
  recipient: string;
  dealership: string;
  line1: string;
  line2: string;
  city: string;
  state: string;
  zip: string;
};

export type DeskRequestStatus =
  "requested" | "assigned" | "shipped" | "canceled";
export type DeskTentStatus =
  "stock" | "assigned" | "shipped" | "claimed" | "void";
export type DeskRequest = {
  id: string;
  status: DeskRequestStatus;
  address: DeskAddress | null;
  createdAt: string;
  shippedAt: string | null;
  publicCode: string | null;
  memberHandle: string;
};
export type DeskTent = {
  code: string;
  status: DeskTentStatus;
  createdAt: string;
  claimedAt: string | null;
  expiresAt: string;
};
export type AdminDeskTent = DeskTent & {
  reviewCount: number;
  batchId: string;
  position: number;
  requestId: string | null;
  ownerHandle: string | null;
};
export type DeskBatch = {
  id: string;
  label: string;
  count: number;
  createdAt: string;
  privateReprint: boolean;
};
export class DeskTentError extends Error {}
export function deskTentCodeValid(code: string) {
  return typeof code === "string" && /^[A-Za-z0-9_-]{24}$/.test(code);
}

const regions = new Set(
  "AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY AS GU MP PR VI AA AE AP".split(
    " ",
  ),
);
export function normalizeDeskAddress(input: DeskAddress): DeskAddress {
  function field(value: unknown, max: number, required: boolean) {
    if (value === undefined || value === null) value = "";
    if (
      typeof value !== "string" ||
      /[\u0000-\u001f\u007f]/.test(value) ||
      value.trim().length > max ||
      (required && !value.trim())
    ) {
      throw new DeskTentError(
        "Check the name and mailing address, then try again.",
      );
    }
    return value.trim();
  }
  const state = field(input?.state, 2, true).toUpperCase();
  const zip = field(input?.zip, 10, true);
  if (!regions.has(state) || !/^\d{5}(-\d{4})?$/.test(zip))
    throw new DeskTentError(
      "Enter a U.S. state or territory and a valid ZIP code.",
    );
  return {
    recipient: field(input?.recipient, 100, true),
    dealership: field(input?.dealership, 120, false),
    line1: field(input?.line1, 140, true),
    line2: field(input?.line2, 140, false),
    city: field(input?.city, 100, true),
    state,
    zip,
  };
}
