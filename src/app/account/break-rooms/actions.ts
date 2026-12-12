"use server";

import { revalidatePath } from "next/cache";
import { getCurrentAccount } from "@/lib/auth";
import { BreakRoomError } from "@/lib/break-room-types";
import { cancelRoomInvite, createRoom, getRoomChoices, inviteToRoom, leaveRoom, postToRoom,
  removeRoomMember, respondRoomInvite, shareToRoom } from "@/lib/break-rooms";
import { getNetworkFeed } from "@/lib/feed";
import { getCareerBoard } from "@/lib/careers";

const roomsPath = "/account/break-rooms";
function value(form: FormData, key: string) {
  const input = form.get(key);
  return typeof input === "string" ? input : "";
}

type Result = { error?: string; message?: string; redirect?: string };
export async function updateRoom(form: FormData): Promise<Result> {
  const actor = await getCurrentAccount();
  if (!actor) return { error: "Sign in to use Break Rooms." };
  const roomId = value(form, "roomId"), clientId = value(form, "clientId");
  const operation = value(form, "operation");
  let message = "", redirect: string | undefined;
  try {
    switch (operation) {
      case "create": {
        const id = await createRoom(actor.id, value(form, "name"), clientId);
        redirect = roomsPath + "/" + id;
        break;
      }
      case "invite":
        await inviteToRoom(actor.id, roomId, value(form, "handle"));
        message = "Invitation sent.";
        break;
      case "accept":
      case "decline":
        await respondRoomInvite(actor.id, value(form, "inviteId"), operation === "accept");
        message = operation === "accept" ? "You joined the room." : "Invitation declined.";
        break;
      case "cancel":
        await cancelRoomInvite(actor.id, value(form, "inviteId"));
        message = "Invitation cancelled.";
        break;
      case "remove":
        await removeRoomMember(actor.id, roomId, value(form, "handle"));
        message = "Member removed.";
        break;
      case "leave":
        await leaveRoom(actor.id, roomId);
        redirect = roomsPath;
        break;
      case "message": {
        const file = form.get("file");
        if (typeof file === "string") return { error: "Choose a file to attach." };
        await postToRoom(actor.id, roomId, clientId, value(form, "text"), file);
        message = "Message sent.";
        break;
      }
      case "share": {
        const kind = value(form, "kind");
        if (kind !== "job" && kind !== "post") return { error: "Choose a post or opening." };
        await shareToRoom(actor.id, roomId, clientId, kind, value(form, "targetId"));
        message = "Shared to the room.";
        break;
      }
      default: return { error: "Choose a room action." };
    }
    revalidatePath(roomsPath);
    if (["invite", "accept", "decline", "cancel"].includes(operation)) revalidatePath("/account/activity");
    if (/^[a-f\d-]{36}$/i.test(roomId)) revalidatePath(roomsPath + "/" + roomId);
    return { message, redirect };
  } catch (error) {
    return { error: error instanceof BreakRoomError ? error.message : "Couldn’t confirm the change. Check the room and try again." };
  }
}

export async function roomShareChoices(roomId: string) {
  const rooms = await getRoomChoices();
  if (!rooms.some(room => room.id === roomId)) return { error: "This room is unavailable.", choices: [] };
  const [feed, careers] = await Promise.all([getNetworkFeed(), getCareerBoard()]);
  const posts = feed.items.filter(item => item.kind !== "job").map(item => ({
    kind: "post" as const, id: item.id,
    label: item.author.name + " · " + (item.text || item.original?.text || item.job?.title || "Photo update").slice(0, 85),
  }));
  const jobs = careers.jobs.map(job => ({ kind: "job" as const, id: job.id, label: job.title + " · " + job.dealership }));
  return { choices: [...posts, ...jobs] };
}
