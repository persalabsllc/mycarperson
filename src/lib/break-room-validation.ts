import { z } from "zod";
import {
  BreakRoomError,
  roomMessageLimit,
  roomNameLimit,
} from "./break-room-types";

export function isRoomId(id: unknown): id is string {
  return typeof id === "string" && z.uuid().safeParse(id).success;
}

export function requireRoomId(value: unknown) {
  if (!isRoomId(value))
    throw new BreakRoomError("Refresh the room and try again.");
  return value.toLowerCase();
}

export function roomName(value: unknown) {
  if (typeof value !== "string")
    throw new BreakRoomError("Give your room a name.");
  const name = value.trim();
  if (
    !name ||
    name.length > roomNameLimit ||
    /[\u0000-\u001f\u007f]/u.test(name)
  )
    throw new BreakRoomError(
      "Use a room name between 1 and 80 characters on one line.",
    );
  return name;
}

export function roomBody(value: unknown, hasFile: boolean) {
  if (typeof value !== "string")
    throw new BreakRoomError("Enter a message as text.");
  const body = value.replace(/\r\n?/g, "\n").trim();
  if (!body && !hasFile)
    throw new BreakRoomError("Write a message or attach a file.");
  if (
    body.length > roomMessageLimit ||
    /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u.test(body)
  )
    throw new BreakRoomError("Use up to 4,000 characters of text.");
  return body;
}
