import { publishedPhoto } from "@/lib/photo-store";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const data = await publishedPhoto((await params).id);
  if (!data) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(data), { headers: {
    "Content-Type": "image/jpeg", "X-Content-Type-Options": "nosniff",
    "Cache-Control": "public, max-age=300, must-revalidate",
  } });
}
