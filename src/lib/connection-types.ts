export type Relationship = "guest" | "unpublished" | "self" | "none" | "incoming" | "outgoing" | "connected";
export type ConnectionAction = "request" | "accept" | "decline" | "cancel" | "disconnect";
export type ConnectionResult = { message?: string; error?: string };

export type NetworkPerson = {
  handle: string;
  name: string;
  role: string;
  dealership: string;
  photo: string | null;
  changedAt: number;
  revision: string;
};

export type MemberNetwork = {
  viewer: "guest" | "unpublished" | "published";
  incoming: NetworkPerson[];
  outgoing: NetworkPerson[];
  connections: NetworkPerson[];
};

export type Connection = {
  sender: string;
  recipient: string;
  status: "pending" | "connected" | "declined";
  revision: string;
  changedAt: number;
};
