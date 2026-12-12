export const maxUpdateLength = 1200;
export const maxShareNoteLength = 500;
export const feedPageSize = 20;
export const maxFeedPhotoAltLength = 250;

export type FeedPerson = { name: string; handle: string; photo: string | null };
export type FeedJob = { id: string; title: string; dealership: string; location: string; department: string };
export type FeedKind = "update" | "job" | "shared-job" | "shared-update";
export type FeedItem = {
  id: string;
  kind: FeedKind;
  author: FeedPerson;
  mine: boolean;
  text: string;
  createdAt: string;
  photo: string | null;
  photoAlt: string | null;
  job: FeedJob | null;
  original: { id: string; text: string; photo: string | null; photoAlt: string | null; author: FeedPerson } | null;
  canShare: boolean;
  hasComments: boolean;
};
export type FeedPage = { viewer: "guest" | "unpublished" | "unconnected" | "published"; items: FeedItem[]; nextCursor: string | null };
export type FeedActionResult = { message?: string; error?: string };
