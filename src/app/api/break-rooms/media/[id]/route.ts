import { getRoomMedia } from "@/lib/break-rooms";

export const dynamic = "force-dynamic";
const privateHeaders = {
  "Cache-Control": "private, no-store, max-age=0",
  Vary: "Cookie",
  "X-Content-Type-Options": "nosniff",
  "Cross-Origin-Resource-Policy": "same-origin",
  "Content-Security-Policy": "default-src 'none'; sandbox",
};

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const media = await getRoomMedia((await params).id);
  if (!media)
    return new Response(null, { status: 404, headers: privateHeaders });
  const disposition = media.mime === "image/jpeg" ? "inline" : "attachment";
  const filename = encodeURIComponent(media.filename).replace(
    /['()*]/g,
    (c) => "%" + c.charCodeAt(0).toString(16),
  );
  return new Response(new Uint8Array(media.bytes), {
    headers: {
      ...privateHeaders,
      "Content-Type": media.mime,
      "Content-Disposition": disposition + "; filename*=UTF-8''" + filename,
    },
  });
}
