export class BreakRoomError extends Error {}
export const roomNameLimit = 80;
export const roomMessageLimit = 4000;
export const roomFileLimit = 3 * 1024 * 1024;
export const roomPhotoLimit = 768 * 1024;

export interface RoomPerson {
  name: string;
  handle: string;
}
export interface RoomChoice {
  id: string;
  name: string;
}
export interface RoomLobby {
  viewer: "guest" | "unpublished" | "member";
  rooms: RoomChoice[];
  invitations: { id: string; room: RoomChoice; inviter: RoomPerson }[];
}
export type RoomShared =
  | { kind: "unavailable" }
  | {
      kind: "post" | "job";
      title: string;
      url: string | null;
      body: string;
      photo?: string | null;
      photoAlt?: string | null;
    };
export interface RoomPost {
  id: string;
  author: RoomPerson;
  createdAt: string;
  body: string;
  attachment: { name: string; mime: string; url: string } | null;
  shared: RoomShared | null;
}
export interface RoomDetail extends RoomChoice {
  owner: boolean;
  members: RoomPerson[];
  pending: { id: string; person: RoomPerson }[];
  invitees: RoomPerson[];
  posts: RoomPost[];
  olderCursor: string | null;
}
