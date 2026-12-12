export const maxMessageLength = 4000;
export const messagePageSize = 40;

export type Peer = { handle: string; name: string; photo: string | null };

export type DirectMessage = {
  id: string;
  text: string;
  mine: boolean;
  sentAt: string;
  /** For the viewer's incoming messages only. */
  read: boolean;
};

export type InboxThread = { peer: Peer; latest: DirectMessage | null; unread: number };
export type MessageInbox = { viewer: "guest" | "member"; threads: InboxThread[] };
export type MessageThread = {
  peer: Peer;
  revision: string;
  messages: DirectMessage[];
  olderCursor: string | null;
};
export type MessageResult = { error?: string; sentId?: string; clientId?: string };
