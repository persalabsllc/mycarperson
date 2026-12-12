import { readFeedPhoto } from "@/lib/feed-photo-store";

export const dynamic = "force-dynamic";

const privateHeaders = {
  "Cache-Control": "private, no-store, max-age=0",
  "Vary": "Cookie",
  "Cross-Origin-Resource-Policy": "same-origin",
  "X-Content-Type-Options": "nosniff",
};

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const photo = await readFeedPhoto((await params).id);
  if (!photo) return new Response(null, { status: 404, headers: privateHeaders });
  return new Response(new Uint8Array(photo), { headers: { ...privateHeaders, "Content-Type": "image/jpeg" } });
}
