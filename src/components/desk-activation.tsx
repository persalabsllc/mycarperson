"use client";

import { useLayoutEffect, type RefObject } from "react";
import { deskTentCodeValid } from "@/lib/desk-tent-types";

const storageKey = "mycarperson.desk-activation";
const lifetime = 30 * 60 * 1000;
const validSecret = /^[0-9A-HJKMNP-TV-Z]{32}$/;
type Saved = { code: string; secret: string; expires: number };
let inMemory: Saved | null = null;
let expiryTimer: number | undefined;

function saved(): Saved | null {
  let entry = inMemory;
  try {
    const raw = sessionStorage.getItem(storageKey);
    entry = raw ? JSON.parse(raw) : inMemory;
  } catch { /* Some private browsing modes block session storage. */ }
  if (entry && deskTentCodeValid(entry.code) && validSecret.test(entry.secret) &&
      Number.isFinite(entry.expires) && entry.expires > Date.now() && entry.expires <= Date.now() + lifetime) return entry;
  inMemory = null;
  try { sessionStorage.removeItem(storageKey); } catch { /* Storage is optional. */ }
  return null;
}

export function forgetDeskActivation(code: string) {
  if (saved()?.code !== code) return;
  inMemory = null;
  window.clearTimeout(expiryTimer);
  try { sessionStorage.removeItem(storageKey); } catch { /* Storage is optional. */ }
}

function armExpiry(entry: Saved) {
  window.clearTimeout(expiryTimer);
  expiryTimer = window.setTimeout(() => { saved(); }, Math.max(0, entry.expires - Date.now()) + 1);
}

// The insert fragment is local to the scanning tab. No request or navigation receives it.
function takeFragment() {
  const hash = window.location.hash;
  if (!hash.startsWith("#activate=")) return null;
  history.replaceState(history.state, "", window.location.pathname + window.location.search);
  return hash.slice("#activate=".length);
}

export function useDeskActivation(code: string, field?: RefObject<HTMLInputElement | null>, clear = false) {
  useLayoutEffect(() => {
    let inputTimer: number | undefined;
    let applied = "";
    function sync() {
      const scanned = takeFragment();
      if (clear) { forgetDeskActivation(code); return; }
      if (scanned !== null) {
        if (validSecret.test(scanned)) {
          const entry = { code, secret: scanned, expires: Date.now() + lifetime };
          inMemory = entry;
          try { sessionStorage.setItem(storageKey, JSON.stringify(entry)); } catch { /* Continue in this tab. */ }
        } else forgetDeskActivation(code);
      }
      const entry = saved();
      const input = field?.current;
      window.clearTimeout(inputTimer);
      if (entry) armExpiry(entry);
      if (entry?.code === code && input) {
        if (!input.value || input.value === applied || scanned !== null) {
          applied = entry.secret;
          input.value = applied;
        }
        inputTimer = window.setTimeout(sync, Math.max(0, entry.expires - Date.now()) + 1);
      } else if (input && input.value === applied) {
        input.value = "";
        applied = "";
      }
    }
    sync();
    window.addEventListener("hashchange", sync);
    window.addEventListener("pageshow", sync);
    document.addEventListener("visibilitychange", sync);
    return () => {
      window.clearTimeout(inputTimer);
      window.removeEventListener("hashchange", sync);
      window.removeEventListener("pageshow", sync);
      document.removeEventListener("visibilitychange", sync);
    };
  }, [code, field, clear]);
}

export function CaptureDeskActivation({ code }: { code: string }) {
  useDeskActivation(code);
  return null;
}
export function ClearDeskActivation({ code }: { code: string }) {
  useDeskActivation(code, undefined, true);
  return null;
}

// A full reload during signup or publication starts a new JS runtime. Rearm the
// existing deadline without copying the secret into page props or form data.
export function ResumeDeskActivationExpiry() {
  useLayoutEffect(() => {
    const entry = saved();
    if (entry) armExpiry(entry);
  }, []);
  return null;
}
