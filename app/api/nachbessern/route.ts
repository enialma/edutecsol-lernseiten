// Bessert eine bestehende Lernseite im Hintergrund nach einem Auftrag der Lehrperson nach: prüfen, Auftrag eintragen,
// sofort antworten ({ auftrag: id }); die KI-Arbeit (Ersetzungsblöcke einsetzen, prüfen, als neue Fassung speichern)
// läuft in after() weiter (lib/auftrag-lauf.ts). Gleiche KI wie beim Erzeugen, zählt 0.2 in deren Kontingent.
import { after } from "next/server";
import { auth } from "@/auth";
import { PROVIDER_LABELS, providersFor, type Provider } from "@/lib/ai";
import { isSwissOnly } from "@/lib/users";
import { anzahlNachbesserungen, getPage } from "@/lib/pages";
import { quotaFor } from "@/lib/quota";
import { KOSTEN_NACHBESSERN, kontZahl, reicht } from "@/lib/kontingent";
import { MAX_AUFTRAG, MAX_NACHBESSERUNGEN } from "@/lib/nachbessern";
import { entferneFehlerZuSeite, laufenderAuftrag, nachbessernLaeuft, startAuftrag } from "@/lib/auftraege";
import { nachbessernLauf } from "@/lib/auftrag-lauf";

export const runtime = "nodejs";
// Gilt auch für die Arbeit in after(); der Lauf bricht 20 s vorher selbst ab
export const maxDuration = 600;
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const start = Date.now();
  const session = await auth();
  if (!session?.user?.id) return new Response("Nicht angemeldet.", { status: 401 });
  const userId = Number(session.user.id);
  const isAdmin = session.user.role === "admin";

  const body = (await req.json().catch(() => ({}))) as { id?: unknown; auftrag?: unknown };
  const id = Number(body.id);
  const auftrag = String(body.auftrag ?? "").trim();
  if (!auftrag) return new Response("Bitte beschreibe, was an der Seite geändert werden soll.", { status: 400 });
  if (auftrag.length > MAX_AUFTRAG) return new Response(`Der Auftrag ist zu lang (höchstens ${MAX_AUFTRAG.toLocaleString("de-CH")} Zeichen).`, { status: 400 });

  const page = Number.isInteger(id) ? await getPage(id, userId, isAdmin) : null;
  if (!page) return new Response("Seite nicht gefunden.", { status: 404 });
  if (page.user_id !== userId && !isAdmin) return new Response("Nur eigene Seiten lassen sich nachbessern. Kopiere die Seite zuerst in deine Sammlung.", { status: 403 });
  // Vor dem KI-Aufruf prüfen, damit keine Kosten anfallen; beim Speichern wird nochmals geprüft
  const limit = isAdmin ? null : MAX_NACHBESSERUNGEN;
  const grenzeErreicht = `Diese Seite wurde schon ${MAX_NACHBESSERUNGEN}-mal nachgebessert, mehr geht nicht. Du kannst weiterhin eine frühere Fassung verwenden oder eine neue Seite erzeugen.`;
  if (limit !== null && (await anzahlNachbesserungen(page.id)) >= limit) return new Response(grenzeErreicht, { status: 429 });
  if (await nachbessernLaeuft(page.id)) return new Response("Diese Seite wird gerade schon nachgebessert. Bitte warten, bis das fertig ist.", { status: 409 });
  const lauf = await laufenderAuftrag(userId);
  if (lauf) return new Response(`Gerade läuft schon ein Auftrag («${lauf.titel}»). Sobald er fertig ist, kannst du nachbessern.`, { status: 409 });

  // Dieselbe KI wie beim Erzeugen; im Schulmodus «KI nur Schweiz» oder wenn sie nicht eingerichtet ist, die erste erlaubte
  const allowed = providersFor(await isSwissOnly(userId));
  const original = page.provider as Provider;
  const provider = allowed.includes(original) ? original : allowed[0];
  if (!provider) return new Response("Kein passender KI-Anbieter eingerichtet.", { status: 503 });
  // Kontingent: eine Nachbesserung zählt 0.2 einer Lernseite bei dieser KI (Admins ohne Limit)
  if (!reicht((await quotaFor(userId, isAdmin))[provider], KOSTEN_NACHBESSERN)) {
    return new Response(`Dein Monatskontingent mit ${PROVIDER_LABELS[provider]} ist aufgebraucht (eine Nachbesserung braucht ${kontZahl(KOSTEN_NACHBESSERN)}). Am Monatsersten wird es zurückgesetzt.`, { status: 429 });
  }

  const auftragId = await startAuftrag({ userId, art: "nachbessern", pageId: page.id, titel: page.title, auftrag, provider });
  if (!auftragId) return new Response("Gerade läuft schon ein Auftrag. Sobald er fertig ist, kannst du nachbessern.", { status: 409 });
  // Frühere fehlgeschlagene Versuche zu dieser Seite sind damit erledigt
  await entferneFehlerZuSeite(page.id, userId);
  after(() => nachbessernLauf({ auftragId, userId, page, auftrag, provider, limit, grenzeErreicht, start }));
  return Response.json({ auftrag: auftragId });
}
