"use server";

import { randomUUID } from "node:crypto";
import { memberLanding } from "@/lib/member-landing";
import { accountReturnPath } from "@/lib/account-return";
import { redirect } from "next/navigation";
import {
  accountHandle, checkPassword, digest, hashPassword, matchesDigest,
  newRecoveryCode, normalizeRecoveryCode, validPassword,
} from "@/lib/account-credentials";
import type { Account } from "@/lib/account-types";
import {
  AccountError, addSession, endSession, getCurrentAccount,
  limitAuthRequests, newSession, signInCookie,
} from "@/lib/auth";
import { mutateState, readByField, readDocument } from "@/lib/store";

export interface AccountResult {
  error?: string;
  recoveryCode?: string;
  continueTo?: string;
  handle?: string;
  closed?: boolean;
  form?: "close" | "rotate";
}

function field(data: FormData, name: string, max = 128) {
  const value = data.get(name);
  return typeof value === "string" && value.length <= max ? value : "";
}

function resultFor(error: unknown): AccountResult {
  return { error: error instanceof AccountError ? error.message : "We couldn’t reach your account. Please try again." };
}

function newPassword(data: FormData) {
  const password = field(data, "password");
  if (!validPassword(password)) throw new AccountError("Use a password between 15 and 128 characters.");
  return password;
}

async function register(data: FormData, handle: string) {
  const password = newPassword(data);
  if (handle === "kyle" && !matchesDigest(field(data, "claimCode").trim(), process.env.MYCARPERSON_KYLE_CLAIM_SHA256)) {
    throw new AccountError("Enter the private claim code for this reserved handle.");
  }
  const recoveryCode = newRecoveryCode();
  const account: Account = {
    id: randomUUID(), handle, passwordHash: await hashPassword(password),
    recoveryHash: digest(normalizeRecoveryCode(recoveryCode)), createdAt: new Date().toISOString(),
  };
  const session = newSession(account.id);
  await mutateState((state) => {
    if (state.accounts.some((row) => row.handle === handle) || state.retiredHandles.some((row) => row.handle === handle)) {
      throw new AccountError("That handle has already been claimed. Sign in or choose another.");
    }
    state.accounts.push(account);
    state.sessions = addSession(state.sessions, session.row);
  }, ["accounts", "sessions", "retiredHandles"]);
  await signInCookie(session.token);
  return { recoveryCode, handle, continueTo: accountReturnPath(field(data, "returnTo")) ?? "/studio" };
}

async function logIn(data: FormData, handle: string) {
  const credentialsError = "The handle or password is incorrect.";
  const [account] = await readByField("accounts", "handle", handle);
  const password = field(data, "password");
  if (!password || !(await checkPassword(password, account?.passwordHash)) || !account) {
    throw new AccountError(credentialsError);
  }
  const destination = await memberLanding(account.id, field(data, "returnTo"));
  const session = newSession(account.id);
  await mutateState((state) => {
    const current = state.accounts.find((row) => row.id === account.id);
    if (!current || current.passwordHash !== account.passwordHash) throw new AccountError(credentialsError);
    state.sessions = addSession(state.sessions, session.row);
  }, ["accounts", "sessions"]);
  await signInCookie(session.token);
  return destination;
}

async function recover(data: FormData, handle: string) {
  const password = newPassword(data);
  const provided = normalizeRecoveryCode(field(data, "recoveryCode"));
  const [account] = await readByField("accounts", "handle", handle);
  const credentialsError = "The handle or recovery code is incorrect.";
  if (!/^[a-f0-9]{40}$/.test(provided) || !matchesDigest(provided, account?.recoveryHash) || !account) {
    throw new AccountError(credentialsError);
  }
  const destination = await memberLanding(account.id, field(data, "returnTo"));
  const passwordHash = await hashPassword(password);
  const recoveryCode = newRecoveryCode();
  const session = newSession(account.id);
  await mutateState((state) => {
    const current = state.accounts.find((row) => row.id === account.id);
    if (!current || current.recoveryHash !== account.recoveryHash) throw new AccountError(credentialsError);
    current.passwordHash = passwordHash;
    current.recoveryHash = digest(normalizeRecoveryCode(recoveryCode));
    state.sessions = addSession(state.sessions.filter((row) => row.accountId !== account.id), session.row);
  }, ["accounts", "sessions"]);
  await signInCookie(session.token);
  return { recoveryCode, handle, continueTo: destination };
}

async function reauthenticate(data: FormData, operation: "rotate" | "close") {
  const signedIn = await getCurrentAccount();
  if (!signedIn) throw new AccountError("Sign in to make this change.");
  await limitAuthRequests(operation, signedIn.handle);
  const account = await readDocument("accounts", signedIn.id);
  const password = field(data, "password");
  if (!account || !password || !(await checkPassword(password, account.passwordHash))) {
    throw new AccountError("Your current password is incorrect.");
  }
  return account;
}

async function closeAccount(data: FormData) {
  const account = await reauthenticate(data, "close");
  if (field(data, "confirmation", 50) !== account.handle) throw new AccountError("Type your exact handle to confirm account closure.");
  await mutateState((state) => {
    const current = state.accounts.find((row) => row.id === account.id);
    if (!current || current.passwordHash !== account.passwordHash) throw new AccountError("Your account changed. Please try again.");
    state.retiredHandles.push({ handle: account.handle });
    state.accounts = state.accounts.filter((row) => row.id !== account.id);
    state.sessions = state.sessions.filter((row) => row.accountId !== account.id);
    state.profiles = state.profiles.filter((row) => row.accountId !== account.id);
    state.reviewInvites = state.reviewInvites.filter((row) => row.accountId !== account.id);
    state.reviews = state.reviews.filter((row) => row.accountId !== account.id);
  }, ["accounts", "retiredHandles", "sessions", "profiles", "reviewInvites", "reviews"]);
  await signInCookie("");
  return { closed: true };
}

async function rotateCode(data: FormData) {
  const account = await reauthenticate(data, "rotate");
  const recoveryCode = newRecoveryCode();
  await mutateState((state) => {
    const current = state.accounts.find((row) => row.id === account.id);
    if (!current || current.passwordHash !== account.passwordHash || current.recoveryHash !== account.recoveryHash) {
      throw new AccountError("Your account changed. Please try again.");
    }
    current.recoveryHash = digest(normalizeRecoveryCode(recoveryCode));
  }, ["accounts"]);
  return { recoveryCode, handle: account.handle };
}

export async function accountAction(_previous: AccountResult, data: FormData): Promise<AccountResult> {
  const mode = field(data, "mode", 12);
  let destination: string;
  try {
    if (mode === "close") return await closeAccount(data);
    if (mode === "rotate") return await rotateCode(data);
    if (mode !== "register" && mode !== "login" && mode !== "recover") throw new AccountError("Choose an account action.");
    const handle = accountHandle(field(data, "handle", 50));
    if (!handle) throw new AccountError("Choose an available handle using 3–50 lowercase letters, numbers, or single hyphens.");
    await limitAuthRequests(mode, handle);
    if (mode === "register") return await register(data, handle);
    if (mode === "recover") return await recover(data, handle);
    destination = await logIn(data, handle);
  } catch (error) {
    return { ...resultFor(error), form: mode === "close" || mode === "rotate" ? mode : undefined };
  }
  redirect(destination);
}

export async function logout() {
  await endSession();
  redirect("/account?mode=login");
}
