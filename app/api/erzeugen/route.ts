// Erzeugt eine Lernseite im Hintergrund: prüfen, Material auslesen, Auftrag eintragen und sofort antworten ({ auftrag: id });
// die KI-Erzeugung läuft danach in after() weiter (lib/auftrag-lauf.ts), auch wenn der Browser geschlossen wird.
// Mit retry=<id> wird ein fehlgeschlagener Auftrag mit denselben Angaben und demselben Material neu gestartet.
// Mit von=<id> kommen die (evtl. geänderten) Angaben aus dem Formular; vonMaterial=1 nimmt das Material des fehlgeschlagenen
// oder abgebrochenen Auftrags (Datei muss nicht nochmals hochgeladen werden). Dieser Auftrag wird danach entfernt.
import { after } from "next/server";
import { auth } from "@/auth";
import { PROVIDER_LABELS, providersFor, type Provider } from "@/lib/ai";
import { isSwissOnly } from "@/lib/users";
import { extractFromFile, type Extracted } from "@/lib/extract";
import { LIMITS, quotaFor } from "@/lib/quota";
import { KOSTEN_SEITE, kontZahl, reicht, restKontingent } from "@/lib/kontingent";
import { type GenParams } from "@/lib/prompt";
import { STANDARD_DESIGN, istDesign, type DesignId } from "@/lib/designs";
import { entferneAuftrag, getAuftragVoll, laufenderAuftrag, startAuftrag } from "@/lib/auftraege";
import { erzeugenLauf } from "@/lib/auftrag-lauf";
import { DIFFART_WAHL, MAX_EIGEN_LEN, MAX_EIGENE, SOZIALFORMEN, zugangOptionen, type Sozialform } from "@/lib/achsen";
import { TASKS, type Einsatz } from "@/lib/bildprompt";
import { getImageMeta, setImageShare } from "@/lib/images";

export const runtime = "nodejs";
// Vercel Pro mit Fluid Compute erlaubt bis 800 s; wir nutzen 600 s (gilt auch für die Arbeit in after()) und brechen selbst 20 s vorher ab.
export const maxDuration = 600;
export const dynamic = "force-dynamic";

function pick<T extends string>(v: unknown, allowed: readonly T[], fallback: T): T {
  return (allowed as readonly string[]).includes(String(v)) ? (v as T) : fallback;
}

const TYP_NAME: Record<string, string> = { lernseite: "Lernseite", arbeitsblatt: "Arbeitsblatt", pruefung: "Prüfungsvorbereitung", spiel: "Lernspiel", hilfe: "Lernhilfe" };

const BESETZT = (titel: string) => new Response(`Gerade läuft schon ein Auftrag («${titel}»). Sobald er fertig ist, kannst du den nächsten starten.`, { status: 409 });

/** Mehrfachwert aus dem Formular (JSON-Array von Strings); Ungültiges ergibt eine leere Liste. */
function list(v: unknown): string[] {
  try {
    const a = JSON.parse(String(v ?? "[]"));
    return Array.isArray(a) ? a.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

/** Reicht das Kontingent für eine neue Seite? Sonst die Meldung als Antwort. */
async function kontingentFehlt(userId: number, isAdmin: boolean, provider: Provider, allowed: Provider[]): Promise<Response | null> {
  const quota = (await quotaFor(userId, isAdmin))[provider];
  if (reicht(quota, KOSTEN_SEITE)) return null;
  const other = provider === "claude" && allowed.includes("infomaniak") ? " Mit Infomaniak kannst du weiter erzeugen." : "";
  const rest = restKontingent(quota) ?? 0;
  const wie = rest > 0 ? `reicht nicht mehr für eine neue Lernseite (übrig: ${kontZahl(rest)}, genug zum Nachbessern)` : "ist aufgebraucht";
  return new Response(`Dein Monatskontingent von ${quota.limit ?? LIMITS[provider]} Lernseiten mit ${PROVIDER_LABELS[provider]} ${wie}. Am Monatsersten wird es zurückgesetzt.${other}`, { status: 429 });
}

/** Auftrag eintragen, Arbeit in after() anstossen, sofort antworten. */
async function starten(v: {
  userId: number; provider: Provider; modell: string; params: GenParams; material: Extracted | null; design: DesignId | null;
  start: number; alteId?: number;
}): Promise<Response> {
  const titel = v.params.thema || v.material?.name.replace(/\.[a-z0-9]+$/i, "") || v.params.fach;
  const id = await startAuftrag({
    userId: v.userId, art: "erzeugen", titel, params: v.params, material: v.material?.text ?? null, materialName: v.material?.name || null,
    provider: v.provider, modell: v.modell, design: v.design,
  });
  if (!id) return BESETZT("eine andere Seite");
  // Beim erneuten Versuch den fehlgeschlagenen Auftrag wegräumen (der neue hat Angaben und Material übernommen)
  if (v.alteId) await entferneAuftrag(v.alteId, v.userId, false);
  after(() =>
    erzeugenLauf({
      auftragId: id, userId: v.userId, provider: v.provider, modell: v.modell, params: v.params,
      material: v.material ? { name: v.material.name, text: v.material.text } : null, design: v.design, start: v.start,
    })
  );
  return Response.json({ auftrag: id, titel, typ: TYP_NAME[v.params.typ ?? "lernseite"] ?? "Lernseite" });
}

export async function POST(req: Request) {
  const start = Date.now();
  const session = await auth();
  if (!session?.user?.id) return new Response("Nicht angemeldet.", { status: 401 });
  const userId = Number(session.user.id);
  const isAdmin = session.user.role === "admin";

  // Vorab prüfen, damit niemand umsonst eine Datei hochlädt; der Index in der Datenbank sichert es zusätzlich ab
  const lauf = await laufenderAuftrag(userId);
  if (lauf) return BESETZT(lauf.titel);

  const fd = await req.formData();
  const swissOnly = await isSwissOnly(userId);
  const allowed = providersFor(swissOnly);

  // Erneut versuchen: Angaben und Materialtext aus dem fehlgeschlagenen Auftrag übernehmen
  const retryId = Number(fd.get("retry") ?? 0);
  if (retryId > 0) {
    const alt = await getAuftragVoll(retryId, userId);
    if (!alt || alt.art !== "erzeugen" || alt.status !== "fehler" || !alt.params) {
      return new Response("Dieser Auftrag lässt sich nicht mehr wiederholen. Bitte die Seite neu erzeugen.", { status: 404 });
    }
    // Gleiche KI wie beim ersten Versuch, falls noch erlaubt (z. B. Schulmodus «KI nur Schweiz» inzwischen eingeschaltet)
    const provider = allowed.includes(alt.provider as Provider) ? (alt.provider as Provider) : allowed[0];
    if (!provider) return new Response("Kein passender KI-Anbieter eingerichtet.", { status: 503 });
    const fehlt = await kontingentFehlt(userId, isAdmin, provider, allowed);
    if (fehlt) return fehlt;
    const material: Extracted | null = alt.material ? { name: alt.material_name ?? "", text: alt.material, truncated: false, kind: "text" } : null;
    return starten({
      userId, provider, modell: isAdmin ? alt.modell ?? "" : "", params: alt.params as unknown as GenParams, material,
      design: istDesign(alt.design) ? alt.design : null, start, alteId: retryId,
    });
  }

  const provider = pick<Provider>(fd.get("provider"), allowed, allowed[0]);
  if (!provider) return new Response(swissOnly ? "Deine Schule nutzt nur KI mit Standort Schweiz, und Infomaniak ist gerade nicht eingerichtet." : "Kein KI-Anbieter konfiguriert.", { status: 503 });
  // Nur Admins dürfen das Modell übersteuern (Modelltests); leer = Standard des Anbieters
  const modellOverride = isAdmin ? String(fd.get("modell") ?? "").trim().slice(0, 120) : "";

  const fehlt = await kontingentFehlt(userId, isAdmin, provider, allowed);
  if (fehlt) return fehlt;

  const params: GenParams = {
    typ: pick(fd.get("typ"), ["lernseite", "arbeitsblatt", "pruefung", "spiel", "hilfe"] as const, "lernseite"),
    dauer: (Number(fd.get("dauer")) === 20 ? 20 : Number(fd.get("dauer")) === 45 ? 45 : 30) as 20 | 30 | 45,
    fach: String(fd.get("fach") ?? "").trim(),
    stufe: String(fd.get("stufe") ?? "").trim(),
    thema: String(fd.get("thema") ?? "").trim(),
    extra: String(fd.get("extra") ?? "").trim(),
    diffart: pick(fd.get("diffart"), DIFFART_WAHL, "niveau"),
    sprache: pick(fd.get("sprache"), ["standard", "einfach", "glossar", "zweisprachig"] as const, "standard"),
    zweitsprache: String(fd.get("zweitsprache") ?? "").trim(),
    twist: pick(fd.get("twist"), ["auto", "ausreisser", "vergleich", "grenzfall", "fehler", "methoden", "transfer"] as const, "auto"),
    niveau: pick(fd.get("niveau"), ["reproduzieren", "anwenden", "beurteilen", "beschriften"] as const, "anwenden"),
  };
  if (!params.fach || !params.stufe) return new Response("Fach und Zielstufe sind Pflicht.", { status: 400 });
  // Design wählbar (vorerst nur Lernseite); andere Typen bekommen das Standarddesign ohne gespeicherte Wahl
  const design: DesignId | null = params.typ === "lernseite" ? (istDesign(fd.get("design")) ? (fd.get("design") as DesignId) : STANDARD_DESIGN) : null;

  // Achsen und Feinsteuerung, nur für Lernseiten: Zugänge, eigene Berufsfelder, Sozialformen, Aufgabenanzahl, Aufgabenvorgaben, LaTeX
  if (params.typ === "lernseite" || params.typ === "arbeitsblatt") {
    const diffart = params.diffart as (typeof DIFFART_WAHL)[number];
    if (diffart === "interesse") {
      const eigene: string[] = [];
      for (const raw of list(fd.get("eigeneBerufsfelder"))) {
        const name = raw.trim();
        if (!name || eigene.some((e) => e.toLowerCase() === name.toLowerCase())) continue;
        if (name.length > MAX_EIGEN_LEN) return new Response(`Eigenes Berufsfeld zu lang (max. ${MAX_EIGEN_LEN} Zeichen): «${name.slice(0, 30)}…»`, { status: 400 });
        eigene.push(name);
      }
      if (eigene.length > MAX_EIGENE) return new Response(`Höchstens ${MAX_EIGENE} eigene Berufsfelder.`, { status: 400 });
      if (eigene.length) params.eigeneBerufsfelder = eigene;
    }
    // Nur Zugänge, die zur Differenzierungsart passen, in Skalen-Reihenfolge
    const gewaehlt = list(fd.get("zugaenge"));
    const zugaenge = zugangOptionen(diffart, params.eigeneBerufsfelder).map((o) => o.v).filter((v) => gewaehlt.includes(v));
    if (!zugaenge.length) return new Response("Bitte mindestens einen Zugang wählen.", { status: 400 });
    params.zugaenge = zugaenge;
    const sozial = list(fd.get("sozialformen"));
    const sozialformen = SOZIALFORMEN.map((o) => o.v).filter((v): v is Sozialform => sozial.includes(v));
    if (!sozialformen.length) return new Response("Bitte mindestens eine Sozialform wählen.", { status: 400 });
    params.sozialformen = sozialformen;

    const anzahlRaw = String(fd.get("aufgaben") ?? "").trim();
    if (anzahlRaw) {
      const n = Number(anzahlRaw);
      if (!Number.isInteger(n) || n < 1 || n > 12) return new Response("Anzahl Aufgaben: bitte eine ganze Zahl von 1 bis 12 oder leer lassen.", { status: 400 });
      params.aufgaben = n;
    }
    const aufgabenText = String(fd.get("aufgabenText") ?? "").trim();
    if (aufgabenText.length > 2000) return new Response("Die Aufgabenbeschreibung ist zu lang (max. 2 000 Zeichen).", { status: 400 });
    if (aufgabenText) params.aufgabenText = aufgabenText;
    if (fd.get("latex") === "true") params.latex = true;
  }

  // Optional: Bild als Material. Lernseite und Arbeitsblatt binden es als Bildaufgabe ein (braucht einen öffentlichen Bildlink),
  // die anderen Typen nutzen nur seinen Inhalt. Die Bilddaten lädt erst der Hintergrundlauf aus der Datenbank: sie gehen nicht
  // durch diese Anfrage und zählen deshalb nicht zur Grenze für hochgeladene Dateien (MAX_UPLOAD_BYTES).
  const bildId = Number(fd.get("bild") ?? 0);
  const einbinden = params.typ === "lernseite" || params.typ === "arbeitsblatt";
  if (bildId > 0) {
    const img = await getImageMeta(bildId, userId, isAdmin);
    if (!img) return new Response("Das gewählte Bild wurde nicht gefunden.", { status: 400 });
    let url = "";
    if (einbinden) {
      const token = img.share_token ?? (img.user_id === userId || isAdmin ? await setImageShare(img.id, userId, isAdmin, true) : null);
      if (!token) return new Response("Für fremde Bilder zuerst «In meine Sammlung kopieren».", { status: 400 });
      const origin = `${req.headers.get("x-forwarded-proto") ?? "https"}://${req.headers.get("x-forwarded-host") ?? req.headers.get("host")}`;
      url = `${origin}/b/${token}`;
    }
    const e = (img.einsatz ?? "beschreiben") as Einsatz;
    const svg = img.mime === "image/svg+xml";
    params.bild = {
      id: img.id, url, title: img.title, auftrag: TASKS[e] ?? TASKS.beschreiben, alt: `KI-generierte Illustration: ${img.title}`,
      svg, size: img.size,
      // Bildprompt als Orientierung bzw. Ersatz, falls der Anbieter kein Bild annimmt (bei SVG steht der Quelltext im Prompt)
      ...(svg ? {} : { beschreibung: img.prompt.slice(0, 1500) }),
    };
  }
  // Beschriftungsaufgabe nur mit eingebundenem Bild; sonst wie bisher «anwenden»
  if (params.niveau === "beschriften") {
    if (!einbinden || !params.bild) params.niveau = "anwenden";
    else {
      const teile = String(fd.get("teile") ?? "").trim();
      if (teile.length > 500) return new Response("Die Teile zum Beschriften sind zu lang (max. 500 Zeichen).", { status: 400 });
      if (teile) params.beschriftenTeile = teile;
    }
  }

  // Material vor dem Antworten auslesen: Fehler (z. B. unlesbare Datei) kommen so direkt zurück,
  // und der Text liegt im Auftrag für «Erneut versuchen»
  const file = fd.get("datei");
  const materialText = String(fd.get("material") ?? "").trim();
  // Fehlgeschlagener Versuch, aus dem das Formular stammt (nur eigene, nur fehlgeschlagene)
  const vonId = Number(fd.get("von") ?? 0);
  const von = vonId > 0 ? await getAuftragVoll(vonId, userId) : null;
  const vonOk = von && von.art === "erzeugen" && (von.status === "fehler" || von.status === "abgebrochen") ? von : null;
  let material: Extracted | null = null;
  try {
    if (file instanceof File && file.size > 0) material = await extractFromFile(file);
    else if (fd.get("vonMaterial") === "1" && vonOk?.material) material = { name: vonOk.material_name ?? "", text: vonOk.material, truncated: false, kind: "text" };
    else if (materialText) material = { name: "", text: materialText, truncated: false, kind: "text" };
  } catch (e) {
    return new Response(e instanceof Error ? e.message : "Die Datei liess sich nicht lesen.", { status: 400 });
  }

  return starten({ userId, provider, modell: modellOverride, params, material, design, start, alteId: vonOk?.id });
}
