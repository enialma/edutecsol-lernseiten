// Öffentlicher Bildlink: Lernende, Moodle oder eine Lernseite laden das Bild ohne Login.
import { getImageByToken } from "@/lib/images";
import { SVG_HEADERS } from "@/lib/svg";

export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const img = await getImageByToken(token);
  if (!img) return new Response("Dieses Bild ist nicht mehr freigegeben.", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  return new Response(Buffer.from(img.data_b64, "base64"), {
    // Kurz zwischenspeichern: nach einer neuen Fassung (Nachbessern) zeigt der gleiche Link bald das neue Bild
    headers: { "Content-Type": img.mime, "Cache-Control": "public, max-age=300", "X-Robots-Tag": "noindex", ...(img.mime === "image/svg+xml" ? SVG_HEADERS : {}) },
  });
}
