// Use a connected canonical origin when configured. Existing links on the
// project's permanent Vercel alias continue to address the same profile.
export function publicLink(
  path: string,
  browserOrigin = window.location.origin,
) {
  const configured = process.env.NEXT_PUBLIC_SITE_URL;
  const stableVercelHost =
    process.env.NEXT_PUBLIC_VERCEL_PROJECT_PRODUCTION_URL;
  const productionAlias =
    process.env.NEXT_PUBLIC_VERCEL_ENV === "production" &&
    stableVercelHost &&
    new URL(browserOrigin).hostname.endsWith(".vercel.app")
      ? `https://${stableVercelHost}`
      : browserOrigin;
  return new URL(path, configured || productionAlias).toString();
}
