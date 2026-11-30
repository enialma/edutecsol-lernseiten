// Liefert das Bild (angemeldet). ?download=1 erzwingt das Speichern (exakte Zeichnungen als PDF), ?pdf=1 zeigt eine
// exakte Zeichnung als PDF an, ?fassung=<id> liefert eine bestimmte Fassung
// (Fenster «Fassungen»); ?v=… dient nur dazu, nach einem Fassungswechsel nicht das zwischengespeicherte Bild zu zeigen.
import { auth } from "@/auth";
import { getBildFassung, getImage } from "@/lib/images";
import { SVG_HEADERS } from "@/lib/svg";
import { svgZuPdf } from "@/lib/svg-pdf";

export const runtime = "nodejs";

export const dynamic = "force-dynamic";

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth();
  if (!session?.user?.id) return new Response("Nicht angemeldet.", { status: 401 });
  const { id } = await params;
  const img = await getImage(Number(id), Number(session.user.id), session.user.role === "admin");
  if (!img) return new Response("Nicht gefunden.", { status: 404 });
  const sp = new URL(req.url).searchParams;
  const download = sp.get("download") === "1";
  const fassungId = Number(sp.get("fassung") ?? 0);
  const f = fassungId > 0 ? await getBildFassung(img.id, fassungId) : null;
  if (fassungId > 0 && !f) return new Response("Fassung nicht gefunden.", { status: 404 });
  const daten = f ?? img;
  const ext = daten.mime === "image/png" ? "png" : daten.mime === "image/svg+xml" ? "svg" : "jpg";
  const slug = img.title.toLowerCase().replace(/[^a-z0-9äöü]+/g, "-").replace(/^-|-$/g, "") || "bild";
  // Exakte Zeichnungen: Herunterladen und «In neuem Tab öffnen» (?pdf=1) als PDF, weil viele SVG nicht öffnen können.
  // Die Anzeige in der App bleibt SVG.
  if (daten.mime === "image/svg+xml" && (download || sp.get("pdf") === "1")) {
    try {
      const pdf = await svgZuPdf(Buffer.from(daten.data_b64, "base64").toString("utf8"), img.title);
      return new Response(new Uint8Array(pdf), {
        headers: {
          "Content-Type": "application/pdf",
          "Cache-Control": "private, max-age=3600",
          "Content-Disposition": `${download ? "attachment" : "inline"}; filename="${slug}-${img.id}.pdf"`,
        },
      });
    } catch (e) {
      console.error("PDF aus Zeichnung fehlgeschlagen", img.id, e);
      return new Response("Die Zeichnung liess sich nicht als PDF ausgeben. Bitte später nochmals versuchen.", { status: 500 });
    }
  }
  return new Response(Buffer.from(daten.data_b64, "base64"), {
    headers: {
      "Content-Type": daten.mime,
      "Cache-Control": "private, max-age=3600",
      // Exakte Zeichnungen (SVG): nichts ausführen, nichts nachladen
      ...(daten.mime === "image/svg+xml" ? SVG_HEADERS : {}),
      ...(download ? { "Content-Disposition": `attachment; filename="${slug}-${img.id}.${ext}"` } : {}),
    },
  });
}
