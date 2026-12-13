import "server-only";

const stableSite = "https://mycarperson.vercel.app";

function isLoopback(host: string) {
  return host === "localhost" || host === "127.0.0.1" || host === "[::1]";
}

function configuredOrigin(value: string | undefined) {
  if (!value) return null;
  try {
    const url = new URL(value);
    if (url.username || url.password || url.search || url.hash || url.pathname !== "/") return null;
    if (isLoopback(url.hostname)) return !process.env.VERCEL && !process.env.VERCEL_ENV &&
      (url.protocol === "https:" || url.protocol === "http:") ? url.origin : null;
    return url.protocol === "https:" ? url.origin : null;
  } catch { return null; }
}

function vercelOrigin(host?: string) {
  return host && /^[a-z0-9-]+\.vercel\.app$/i.test(host) ? "https://" + host : null;
}

// Print from deployment configuration only. Never let request headers choose
// where a physical QR or a private confirmation link will point.
export function deskTentPrintOrigins(): string[] {
  if (process.env.VERCEL_ENV === "preview") {
    const preview = vercelOrigin(process.env.VERCEL_BRANCH_URL) || vercelOrigin(process.env.VERCEL_URL);
    if (!preview) throw new Error("Set the URL of the preview deployment before printing.");
    return [preview];
  }
  const official = configuredOrigin(process.env.NEXT_PUBLIC_SITE_URL);
  if (!process.env.VERCEL && !process.env.VERCEL_ENV && official && isLoopback(new URL(official).hostname)) return [official];
  return [...new Set([official, stableSite].filter((item): item is string => Boolean(item)))];
}

export function deskTentOrigin() {
  return deskTentPrintOrigins()[0];
}
