// Stand eines Hintergrund-Auftrags (Erzeugen oder Nachbessern), abgefragt alle paar Sekunden von AuftragLauf;
// ohne id: der gerade laufende Auftrag der angemeldeten Person (AuftragAbgleich, gegen veraltete Ansichten aus dem Browser-Speicher).
// Liegt bewusst unter /api, ausserhalb der Middleware (/app, /admin): die Abfrage soll nicht als Aktivität zählen,
// sonst würde die automatische Abmeldung bei Inaktivität nie greifen. auth() liest das Sitzungs-Cookie hier nur.
import { auth } from "@/auth";
import { getAuftrag, laufenderAuftrag } from "@/lib/auftraege";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const session = await auth();
  if (!session?.user?.id) return new Response("Nicht angemeldet.", { status: 401 });
  const idText = new URL(req.url).searchParams.get("id");
  if (idText === null) {
    const bereich = new URL(req.url).searchParams.get("bereich") === "bild" ? "bild" : "seite";
    const l = await laufenderAuftrag(Number(session.user.id), bereich);
    return Response.json({ laeuft: l ? { id: l.id, art: l.art, page_id: l.page_id } : null }, { headers: { "Cache-Control": "no-store" } });
  }
  const id = Number(idText);
  if (!Number.isInteger(id) || id <= 0) return new Response("Ungültiger Auftrag.", { status: 400 });
  const a = await getAuftrag(id, Number(session.user.id), session.user.role === "admin");
  // Gelöscht (z. B. Seite gelöscht) gilt wie beendet: die Ansicht lädt neu
  if (!a) return Response.json({ status: "weg" }, { headers: { "Cache-Control": "no-store" } });
  return Response.json(
    { status: a.status, fortschritt: a.fortschritt, sekunden: a.sekunden, fehler: a.fehler, page_id: a.page_id },
    { headers: { "Cache-Control": "no-store" } }
  );
}
