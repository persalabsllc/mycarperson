import "server-only";
import { randomBytes } from "node:crypto";
import { cookies, headers } from "next/headers";
import { digest } from "./account-credentials";
import type { AuthAttempt, Session, SignedInAccount } from "./account-types";
import { mutateState, readDocument } from "./store";

const secureCookie = process.env.NODE_ENV === "production";
const cookieName = secureCookie ? "__Host-mycarperson.session" : "mycarperson.session";
const sessionLifetime = 60 * 60 * 24 * 30;

function sessionCookie(token: string) {
  return cookies().then((jar) => jar.set(cookieName, token, {
    httpOnly: true, secure: secureCookie, sameSite: "lax", path: "/",
    maxAge: token ? sessionLifetime : 0,
  }));
}

export async function getCurrentAccount(): Promise<SignedInAccount | null> {
  const token = (await cookies()).get(cookieName)?.value;
  if (!token || !/^[A-Za-z0-9_-]{43}$/.test(token)) return null;
  const session = await readDocument("sessions", digest(token));
  if (!session || session.expiresAt <= Date.now()) return null;
  const account = await readDocument("accounts", session.accountId);
  return account ? { id: account.id, handle: account.handle } : null;
}

export function newSession(accountId: string) {
  const token = randomBytes(32).toString("base64url");
  const row: Session = { accountId, tokenHash: digest(token), expiresAt: Date.now() + sessionLifetime * 1000 };
  return { token, row };
}

export function addSession(sessions: Session[], session: Session) {
  const active = sessions.filter((row) => row.expiresAt > Date.now());
  const other = active.filter((row) => row.accountId !== session.accountId);
  const existing = active.filter((row) => row.accountId === session.accountId)
    .sort((a, b) => a.expiresAt - b.expiresAt).slice(-7);
  return [...other, ...existing, session];
}

export async function signInCookie(token: string) {
  await sessionCookie(token);
}

export async function endSession() {
  const token = (await cookies()).get(cookieName)?.value;
  if (token) {
    const tokenHash = digest(token);
    await mutateState((state) => {
      state.sessions = state.sessions.filter((row) => row.tokenHash !== tokenHash && row.expiresAt > Date.now());
    }, ["sessions"]);
  }
  await sessionCookie("");
}

export class AccountError extends Error {}

export async function limitAuthRequests(operation: "register" | "login" | "recover" | "rotate" | "close", handle: string) {
  const requestHeaders = await headers();
  // Vercel overwrites this header at its edge. Other deployments share a fallback bucket.
  const ip = process.env.VERCEL
    ? requestHeaders.get("x-vercel-forwarded-for")?.split(",")[0].trim() || "unknown"
    : "local";
  const interval = 15 * 60 * 1000;
  const keys: [string, number][] = [
    [digest(operation + "/ip/" + ip), operation === "register" ? 20 : 80],
    [digest(operation + "/handle/" + ip + "/" + handle), 10],
  ];
  const allowed = await mutateState((state) => {
    const now = Date.now();
    state.authAttempts = state.authAttempts.filter((entry) => entry.resetsAt > now);
    const entries = keys.map(([key, max]) => {
      const current = state.authAttempts.find((item) => item.key === key);
      const entry: AuthAttempt = current ?? { key, count: 0, resetsAt: now + interval };
      return { entry, current, max };
    });
    if (entries.some(({ entry, max }) => entry.count >= max)) return false;
    for (const { entry, current } of entries) {
      entry.count++;
      if (!current) state.authAttempts.push(entry);
    }
    return true;
  }, ["authAttempts"]);
  if (!allowed) throw new AccountError("Too many attempts. Please try again in 15 minutes.");
}
