import type { Connection, ConnectionAction, Relationship } from "./connection-types";

export const day = 86_400_000;
export const dailyRequestLimit = 20;
export const inboxLimit = 100;
export class ConnectionError extends Error {}

type Decision = {
  change: "request" | "accept" | "decline" | "remove" | "none";
  message: string;
};

export function pairKey(a: string, b: string) {
  return a < b ? a + ":" + b : b + ":" + a;
}

export function relationshipTo(actor: string, edge: Connection | null): Relationship {
  if (!edge || (edge.sender !== actor && edge.recipient !== actor) || edge.status === "declined") return "none";
  if (edge.status === "connected") return "connected";
  return edge.sender === actor ? "outgoing" : "incoming";
}

export function decideConnection(
  actor: string, peer: string, action: ConnectionAction, revision: string, edge: Connection | null, now: number,
): Decision {
  if (actor === peer) throw new ConnectionError("Choose another member to connect with.");
  if (edge && pairKey(edge.sender, edge.recipient) !== pairKey(actor, peer))
    throw new ConnectionError("This connection is unavailable.");

  const relation = relationshipTo(actor, edge);
  if (action === "request") {
    if (relation === "outgoing") return { change: "none", message: "Request already sent." };
    if (relation === "connected") return { change: "none", message: "You’re connected." };
    if (relation === "incoming") return { change: "accept", message: "You’re connected." };
    if (edge?.status === "declined" && edge.sender === actor && edge.changedAt + 30 * day > now)
      throw new ConnectionError("You can’t send another request to this member yet.");
    return { change: "request", message: "Connection request sent." };
  }

  if (action === "accept" && relation === "connected") return { change: "none", message: "You’re connected." };
  if (!edge && ["decline", "cancel", "disconnect"].includes(action))
    return { change: "none", message: "This connection request or connection has already been removed." };
  if (action === "decline" && edge?.status === "declined" && edge.recipient === actor)
    return { change: "none", message: "Request declined." };
  if (!edge || edge.revision !== revision)
    throw new ConnectionError("This request has changed. Refresh your network to see its current status.");

  switch (action) {
    case "accept":
      if (relation === "incoming") return { change: "accept", message: "You’re connected." };
      break;
    case "decline":
      if (relation === "incoming") return { change: "decline", message: "Request declined." };
      break;
    case "cancel":
      if (relation === "outgoing") return { change: "remove", message: "Request canceled." };
      break;
    case "disconnect":
      if (relation === "connected") return { change: "remove", message: "Connection removed." };
      break;
  }
  throw new ConnectionError("That action isn’t available for this connection.");
}
