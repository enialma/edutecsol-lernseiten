// Bild im Hintergrund erzeugen (JSON {state, provider, quality, von?}) oder nachbessern (JSON {parentId, instruction, quality, alsBild?}),
// oder einen fehlgeschlagenen Versuch wiederholen (JSON {retry}). Prüft, trägt einen Auftrag ein und antwortet sofort
// ({auftrag: id}); die KI-Arbeit läuft in after() weiter (lib/bild-lauf.ts). Pro Person läuft ein Bild-Auftrag aufs Mal,
// unabhängig von Lernseiten. Jedes fertige Bild und jede Nachbesserung zählt 1 Bild im Kontingent, Abbrechen nichts.
import { after } from "next/server";
import { auth } from "@/auth";
import { BILDARTEN, istBildArt, normalize, titleFor, type BildState } from "@/lib/bildprompt";
import { providersFor, type Provider } from "@/lib/ai";
import { canRefineImages, imageProvidersFor, type ImageProvider, type Quality } from "@/lib/imagegen";
import { isSwissOnly } from "@/lib/users";
import { getImage, anzahlBildNachbesserungen } from "@/lib/images";
import { imageQuotaFor, LIMIT_BILDER } from "@/lib/quota";
import { bildNachbessernLaeuft, entferneAuftrag, entferneFehlerZuBild, getAuftragVoll, laufenderAuftrag, startAuftrag } from "@/lib/auftraege";
import { bildLauf, bildNachbessernLauf, bildSvgLauf, MAX_BILD_NACHBESSERUNGEN } from "@/lib/bild-lauf";

/** Text-KI für exakte Zeichnungen (SVG): immer Infomaniak (Schweiz, schneller und günstiger); nur ohne Infomaniak die erste erlaubte. */
function zeichnerFuer(swissOnly: boolean): Provider | null {
  const erlaubt = providersFor(swissOnly);
  return erlaubt.includes("infomaniak") ? "infomaniak" : erlaubt[0] ?? null;
}

export const runtime = "nodejs";
// Gilt auch für die Arbeit in after(); der Lauf bricht 20 s vorher selbst ab
export const maxDuration = 300;
export const dynamic = "force-dynamic";

const besetzt = (titel: string) => new Response(`Gerade entsteht schon ein Bild («${titel}»). Sobald es fertig ist, kannst du das nächste starten.`, { status: 409 });

export async function POST(req: Request) {
  const start = Date.now();
  const session = await auth();
  if (!session?.user?.id) return new Response("Nicht angemeldet.", { status: 401 });
  const userId = Number(session.user.id);
  const isAdmin = session.user.role === "admin";

  const swissOnly = await isSwissOnly(userId);
  const providers = imageProvidersFor(swissOnly);
  const keinBilddienst = () => new Response(swissOnly ? "Deine Schule nutzt nur KI mit Standort Schweiz, und der Bilddienst von Infomaniak ist gerade nicht eingerichtet." : "Kein Bilddienst konfiguriert (OPENAI_API_KEY fehlt).", { status: 503 });

  let body: { state?: unknown; provider?: string; quality?: string; parentId?: number; instruction?: string; alsBild?: boolean; retry?: number; von?: number };
  try { body = await req.json(); } catch { return new Response("Ungültige Anfrage.", { status: 400 }); }

  const lauf = await laufenderAuftrag(userId, "bild");
  if (lauf) return besetzt(lauf.titel);
  const quota = await imageQuotaFor(userId, isAdmin);
  if (quota.limit !== null && quota.used >= quota.limit) {
    return new Response(`Dein Monatskontingent von ${LIMIT_BILDER} Bildern ist aufgebraucht. Am Monatsersten wird es zurückgesetzt.`, { status: 429 });
  }
  let quality: Quality = body.quality === "high" ? "high" : "medium";

  // ---------- Nachbessern ----------
  if (body.parentId) {
    if (providers.length === 0) return keinBilddienst();
    // Nur OpenAI, daher nicht im Schulmodus «KI nur Schweiz»
    if (!canRefineImages(swissOnly)) return new Response(swissOnly ? "Nachbessern läuft über OpenAI (USA) und ist an deiner Schule ausgeschaltet. Passe stattdessen das Rezept an und erzeuge neu." : "Nachbessern braucht OpenAI (OPENAI_API_KEY fehlt).", { status: 403 });
    const parent = await getImage(Number(body.parentId), userId, isAdmin);
    if (!parent) return new Response("Ausgangsbild nicht gefunden.", { status: 404 });
    if (parent.mime === "image/svg+xml") return new Response("Exakte Zeichnungen (SVG) lassen sich noch nicht nachbessern. Passe das Rezept an und erzeuge neu.", { status: 400 });
    const instruction = String(body.instruction ?? "").trim().slice(0, 1000);
    if (!instruction) return new Response("Änderungsauftrag fehlt.", { status: 400 });
    // Fremde Bilder (Pool, Schule) nur als eigenes Bild; eine neue Fassung nur beim eigenen Bild (oder als Admin)
    const alsBild = body.alsBild === true || (parent.user_id !== userId && !isAdmin);
    const limit = isAdmin ? null : MAX_BILD_NACHBESSERUNGEN;
    if (!alsBild && limit !== null && (await anzahlBildNachbesserungen(parent.id)) >= limit) {
      return new Response(`Dieses Bild wurde schon ${MAX_BILD_NACHBESSERUNGEN}-mal nachgebessert. Speichere die Nachbesserung als eigenes Bild oder verwende eine frühere Fassung.`, { status: 429 });
    }
    if (await bildNachbessernLaeuft(parent.id)) return new Response("Dieses Bild wird gerade schon nachgebessert. Bitte warten, bis das fertig ist.", { status: 409 });
    const id = await startAuftrag({ userId, art: "bild_nachbessern", imageId: parent.id, titel: parent.title, auftrag: instruction, params: { quality, alsBild }, provider: "openai" });
    if (!id) return besetzt("ein anderes Bild");
    await entferneFehlerZuBild(parent.id, userId);
    after(() => bildNachbessernLauf({ auftragId: id, userId, parent, instruction, quality, alsBild, limit, start }));
    return Response.json({ auftrag: id });
  }

  // ---------- Erzeugen (neu, aus dem Formular nach einem Fehlversuch, oder «Erneut versuchen») ----------
  let state: BildState;
  let provider: ImageProvider | null;
  let alteId: number | null = null;
  if (body.retry) {
    const alt = await getAuftragVoll(Number(body.retry), userId);
    if (!alt || alt.art !== "bild" || !["fehler", "abgebrochen"].includes(alt.status) || !alt.params) {
      return new Response("Dieser Versuch lässt sich nicht mehr wiederholen. Bitte das Bild neu erzeugen.", { status: 404 });
    }
    const p = alt.params as { state?: unknown; quality?: string };
    state = normalize(p.state);
    quality = p.quality === "high" ? "high" : "medium";
    provider = providers.includes(alt.provider as ImageProvider) ? (alt.provider as ImageProvider) : providers[0] ?? null;
    alteId = alt.id;
  } else {
    state = normalize(body.state);
    provider = providers.includes(body.provider as ImageProvider) ? (body.provider as ImageProvider) : providers[0] ?? null;
    if (body.von) {
      const alt = await getAuftragVoll(Number(body.von), userId);
      if (alt && alt.art === "bild" && ["fehler", "abgebrochen"].includes(alt.status)) alteId = alt.id;
    }
  }
  // Neues Rezept: «Was soll zu sehen sein?»; alte Rezepte (Teilen-Link, Erneut versuchen): Motiv, Handlung oder Umgebung
  if (!state.szene.trim() && !state.motiv.trim() && !state.handlung.trim() && !state.umgebung.trim()) {
    return new Response("Beschreibe unter «Was soll zu sehen sein?», was auf dem Bild sein soll.", { status: 400 });
  }
  const titel = titleFor(state);
  // Exakte Zeichnung (Test): die Text-KI zeichnet ein SVG, kein Bildmodell
  if (istBildArt(state.art) && BILDARTEN[state.art].svg) {
    const zeichner = zeichnerFuer(swissOnly);
    if (!zeichner) return new Response("Für exakte Zeichnungen ist keine Text-KI eingerichtet.", { status: 503 });
    const id = await startAuftrag({ userId, art: "bild", titel, params: { state, quality }, provider: zeichner });
    if (!id) return besetzt("ein anderes Bild");
    if (alteId) await entferneAuftrag(alteId, userId, false);
    after(() => bildSvgLauf({ auftragId: id, userId, provider: zeichner, state, start }));
    return Response.json({ auftrag: id, titel });
  }
  if (!provider) return keinBilddienst();
  const id = await startAuftrag({ userId, art: "bild", titel, params: { state, quality }, provider });
  if (!id) return besetzt("ein anderes Bild");
  // Der fehlgeschlagene oder abgebrochene Versuch ist damit erledigt
  if (alteId) await entferneAuftrag(alteId, userId, false);
  const bilddienst = provider;
  after(() => bildLauf({ auftragId: id, userId, provider: bilddienst, state, quality, start }));
  return Response.json({ auftrag: id, titel });
}
