// Aufträge im Hintergrund: Erzeugen und Nachbessern laufen nach der Antwort an den Browser weiter (after() in den
// API-Routen, siehe lib/auftrag-lauf.ts). Die Tabelle zeigt, was läuft, was fertig ist und was fehlgeschlagen ist.
// Pro Person läuft höchstens ein Auftrag je Bereich (Index auftraege_ein_lauf_bereich): eine Seite («seite»: erzeugen,
// nachbessern) und ein Bild («bild»: bild, bild_nachbessern) gleichzeitig. In pages und images landen nur fertige Ergebnisse.
// Status: laeuft → (speichert, nur kurz: Ergebnis wird gespeichert, Abbrechen nicht mehr möglich) → fertig | fehler;
// abgebrochen setzt die Route /api/auftraege/abbrechen, der Lauf merkt es und hört auf. «speichert» gilt nach aussen als «laeuft».
import { db, ready } from "./db";

async function q(sql: string, params: unknown[] = []) {
  await ready();
  return db().query(sql, params as never[]);
}

export type AuftragArt = "erzeugen" | "nachbessern" | "bild" | "bild_nachbessern";
export type AuftragBereich = "seite" | "bild";
export const bereichVon = (art: AuftragArt): AuftragBereich => (art.startsWith("bild") ? "bild" : "seite");
export type AuftragStatus = "laeuft" | "fertig" | "fehler" | "abgebrochen";

export type Auftrag = {
  id: number;
  user_id: number;
  art: AuftragArt;
  page_id: number | null;
  /** Bilder: Ausgangsbild beim Nachbessern; ergebnis_id = entstandenes Bild (neue Fassung: dasselbe Bild) */
  image_id: number | null;
  ergebnis_id: number | null;
  status: AuftragStatus;
  titel: string;
  auftrag: string | null;
  provider: string;
  fehler: string | null;
  notiz: string | null;
  fortschritt: number;
  /** Sekunden seit dem Start (bis jetzt oder bis zum Ende) */
  sekunden: number;
  /** Typ und Rahmen der Seite (Erzeugen), für die Anzeige in der Sammlung */
  typ: string | null;
  fach: string | null;
  stufe: string | null;
};

/** Mit allem, was «Erneut versuchen» braucht. */
export type AuftragVoll = Auftrag & { params: Record<string, unknown> | null; material: string | null; material_name: string | null; modell: string | null; design: string | null };

/** Nach so vielen Minuten gilt ein laufender Auftrag als abgebrochen (Vercel beendet die Funktion nach 10 Minuten). */
export const AUFTRAG_MAX_MIN = 11;

const LAEUFT = `('laeuft', 'speichert')`;
const SPALTEN = `a.id, a.user_id, a.art, a.page_id, a.image_id, a.ergebnis_id, CASE WHEN a.status = 'speichert' THEN 'laeuft' ELSE a.status END AS status, a.titel, a.auftrag, a.provider, a.fehler, a.notiz, a.fortschritt,
  EXTRACT(EPOCH FROM (COALESCE(a.beendet, NOW()) - a.gestartet))::int AS sekunden,
  a.params->>'typ' AS typ, a.params->>'fach' AS fach, a.params->>'stufe' AS stufe`;

/**
 * Hängengebliebene Aufträge (Absturz, Deployment, Zeitlimit) als fehlgeschlagen markieren und Altes löschen:
 * fertige und abgebrochene nach einem Tag, fehlgeschlagene samt Materialtext nach sieben Tagen.
 */
async function aufraeumen() {
  await q(
    `UPDATE auftraege SET status = 'fehler', beendet = NOW(),
       fehler = 'Der Auftrag wurde unterbrochen oder hat länger als 10 Minuten gedauert. Bitte nochmals versuchen, eventuell mit enger gefasstem Thema.'
     WHERE status IN ${LAEUFT} AND gestartet < NOW() - INTERVAL '${AUFTRAG_MAX_MIN} minutes'`
  );
  await q(
    `DELETE FROM auftraege WHERE (status IN ('fertig', 'abgebrochen') AND beendet < NOW() - INTERVAL '1 day')
       OR (status = 'fehler' AND beendet < NOW() - INTERVAL '7 days')`
  );
}

/** Neuen Auftrag eintragen; null, wenn für diese Person schon einer läuft. */
export async function startAuftrag(v: {
  userId: number; art: AuftragArt; pageId?: number | null; imageId?: number | null; titel: string; params?: unknown; material?: string | null;
  materialName?: string | null; auftrag?: string | null; provider: string; modell?: string | null; design?: string | null;
}): Promise<number | null> {
  await aufraeumen();
  const rows = await q(
    `INSERT INTO auftraege (user_id, art, bereich, page_id, image_id, titel, params, material, material_name, auftrag, provider, modell, design)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)
     ON CONFLICT (user_id, bereich) WHERE status = 'laeuft' DO NOTHING RETURNING id`,
    [v.userId, v.art, bereichVon(v.art), v.pageId ?? null, v.imageId ?? null, v.titel, v.params === undefined ? null : JSON.stringify(v.params),
     v.material ?? null, v.materialName ?? null, v.auftrag ?? null, v.provider, v.modell || null, v.design ?? null]
  );
  return rows.length ? Number(rows[0].id) : null;
}

/** Der laufende Auftrag einer Person in einem Bereich (höchstens einer). */
export async function laufenderAuftrag(userId: number, bereich: AuftragBereich = "seite"): Promise<Auftrag | null> {
  await aufraeumen();
  const rows = await q(`SELECT ${SPALTEN} FROM auftraege a WHERE a.user_id = $1 AND a.bereich = $2 AND a.status IN ${LAEUFT}`, [userId, bereich]);
  return (rows[0] as Auftrag) ?? null;
}

/** Stand eines Auftrags für die Abfrage alle paar Sekunden (eigene oder als Admin). */
export async function getAuftrag(id: number, userId: number, isAdmin: boolean): Promise<Auftrag | null> {
  await aufraeumen();
  const rows = await q(`SELECT ${SPALTEN} FROM auftraege a WHERE a.id = $1 AND ($3 OR a.user_id = $2)`, [id, userId, isAdmin]);
  return (rows[0] as Auftrag) ?? null;
}

/** Fehlgeschlagener Auftrag mit allen Angaben für «Erneut versuchen» (nur eigene). */
export async function getAuftragVoll(id: number, userId: number): Promise<AuftragVoll | null> {
  const rows = await q(
    `SELECT ${SPALTEN}, a.params, a.material, a.material_name, a.modell, a.design FROM auftraege a WHERE a.id = $1 AND a.user_id = $2`,
    [id, userId]
  );
  return (rows[0] as AuftragVoll) ?? null;
}

/** Sammlung: laufende und fehlgeschlagene Erzeugungen einer Person (Seiten, die es noch nicht gibt), neueste zuerst. */
export async function offeneErzeugungen(userId: number): Promise<Auftrag[]> {
  await aufraeumen();
  return (await q(
    `SELECT ${SPALTEN} FROM auftraege a WHERE a.user_id = $1 AND a.art = 'erzeugen' AND a.status IN ('laeuft', 'speichert', 'fehler') ORDER BY a.gestartet DESC`,
    [userId]
  )) as Auftrag[];
}

/** Formular: die letzte Erzeugung einer Person (für «Fertig» oder die Fehlermeldung, wenn man im Formular geblieben ist). */
export async function letzteErzeugung(userId: number): Promise<Auftrag | null> {
  const rows = await q(`SELECT ${SPALTEN} FROM auftraege a WHERE a.user_id = $1 AND a.art = 'erzeugen' ORDER BY a.gestartet DESC LIMIT 1`, [userId]);
  return (rows[0] as Auftrag) ?? null;
}

/** Sammlung: laufende oder fehlgeschlagene Nachbesserungen zu diesen Seiten (laufende von allen, fehlgeschlagene nur eigene). */
export async function nachbesserungenZu(pageIds: number[], userId: number): Promise<Map<number, Auftrag>> {
  if (!pageIds.length) return new Map();
  const rows = (await q(
    `SELECT ${SPALTEN} FROM auftraege a WHERE a.art = 'nachbessern' AND a.page_id = ANY($1::int[])
       AND (a.status IN ${LAEUFT} OR (a.status = 'fehler' AND a.user_id = $2)) ORDER BY a.gestartet`,
    [pageIds, userId]
  )) as Auftrag[];
  // Laufende gehen vor (stehen wegen der Sortierung nicht zwingend zuletzt)
  const m = new Map<number, Auftrag>();
  for (const r of rows) if (r.page_id && (!m.has(r.page_id) || r.status === "laeuft")) m.set(r.page_id, r);
  return m;
}

/** Detailseite: laufende Nachbesserung (von wem auch immer), eigene fehlgeschlagene und eigene frisch beendete (15 Minuten). */
export async function nachbessernStand(pageId: number, userId: number): Promise<{ laeuft: Auftrag | null; fehler: Auftrag | null; fertig: Auftrag | null }> {
  await aufraeumen();
  const rows = (await q(
    `SELECT ${SPALTEN} FROM auftraege a WHERE a.art = 'nachbessern' AND a.page_id = $1
       AND (a.status IN ${LAEUFT} OR (a.user_id = $2 AND (a.status = 'fehler' OR (a.status = 'fertig' AND a.beendet > NOW() - INTERVAL '15 minutes'))))
     ORDER BY a.gestartet DESC`,
    [pageId, userId]
  )) as Auftrag[];
  const laeuft = rows.find((r) => r.status === "laeuft") ?? null;
  const neuester = rows.find((r) => r.status !== "laeuft") ?? null;
  return { laeuft, fehler: neuester?.status === "fehler" ? neuester : null, fertig: neuester?.status === "fertig" ? neuester : null };
}

/** Läuft für diese Seite gerade eine Nachbesserung? (Fassung wechseln ist dann gesperrt.) */
export async function nachbessernLaeuft(pageId: number): Promise<boolean> {
  const rows = await q(`SELECT 1 FROM auftraege WHERE art = 'nachbessern' AND page_id = $1 AND status IN ${LAEUFT} LIMIT 1`, [pageId]);
  return rows.length > 0;
}

/** Fortschritt (empfangene Zeichen) während der KI schreibt. */
export async function setFortschritt(id: number, zeichen: number) {
  await q(`UPDATE auftraege SET fortschritt = $2 WHERE id = $1 AND status = 'laeuft'`, [id, zeichen]);
}

/** Erfolgreich beendet: Seite zuordnen, Materialtext löschen. */
export async function auftragFertig(id: number, pageId: number, notiz?: string | null) {
  await q(
    `UPDATE auftraege SET status = 'fertig', page_id = $2, notiz = $3, material = NULL, fehler = NULL, beendet = NOW() WHERE id = $1 AND status IN ${LAEUFT}`,
    [id, pageId, notiz ?? null]
  );
}

/** Fehlgeschlagen: Meldung speichern; Materialtext bleibt für «Erneut versuchen» (höchstens sieben Tage). */
export async function auftragFehler(id: number, fehler: string) {
  await q(`UPDATE auftraege SET status = 'fehler', fehler = $2, beendet = NOW() WHERE id = $1 AND status IN ${LAEUFT}`, [id, fehler.slice(0, 1000)]);
}

/** Beendeten oder fehlgeschlagenen Auftrag entfernen (laufende nicht). */
export async function entferneAuftrag(id: number, userId: number, isAdmin: boolean) {
  await q(`DELETE FROM auftraege WHERE id = $1 AND status NOT IN ${LAEUFT} AND ($3 OR user_id = $2)`, [id, userId, isAdmin]);
}

/** Beim neuen Nachbessern einer Seite die eigenen fehlgeschlagenen Versuche dazu wegräumen. */
export async function entferneFehlerZuSeite(pageId: number, userId: number) {
  await q(`DELETE FROM auftraege WHERE art = 'nachbessern' AND page_id = $1 AND user_id = $2 AND status = 'fehler'`, [pageId, userId]);
}

/** Läuft der Auftrag noch? Der Lauf fragt das alle paar Sekunden, um einen Abbruch zu bemerken (auch wenn er gelöscht wurde). */
export async function laeuftNoch(id: number): Promise<boolean> {
  const rows = await q(`SELECT 1 FROM auftraege WHERE id = $1 AND status = 'laeuft'`, [id]);
  return rows.length > 0;
}

/** Vor dem Speichern des Ergebnisses: «laeuft» → «speichert». false = inzwischen abgebrochen, nichts speichern. */
export async function sichern(id: number): Promise<boolean> {
  const rows = await q(`UPDATE auftraege SET status = 'speichert' WHERE id = $1 AND status = 'laeuft' RETURNING id`, [id]);
  return rows.length > 0;
}

/**
 * Laufenden Auftrag abbrechen (eigene oder als Admin). Liefert, was abgebrochen wurde (für das Kontingent),
 * oder «fertig», wenn das Ergebnis schon gespeichert wird bzw. ist, oder «weg».
 */
export async function abbrechen(id: number, userId: number, isAdmin: boolean): Promise<
  { ergebnis: "abgebrochen"; art: AuftragArt; userId: number; provider: string; sekunden: number } | { ergebnis: "fertig" | "weg" }
> {
  const rows = await q(
    `UPDATE auftraege SET status = 'abgebrochen', fehler = 'Abgebrochen.', beendet = NOW()
     WHERE id = $1 AND ($3 OR user_id = $2) AND status = 'laeuft'
     RETURNING art, user_id, provider, EXTRACT(EPOCH FROM (NOW() - gestartet))::int AS sekunden`,
    [id, userId, isAdmin]
  );
  if (rows.length) {
    const r = rows[0] as { art: AuftragArt; user_id: number; provider: string; sekunden: number };
    return { ergebnis: "abgebrochen", art: r.art, userId: Number(r.user_id), provider: r.provider, sekunden: Number(r.sekunden) };
  }
  const st = await q(`SELECT status FROM auftraege WHERE id = $1 AND ($3 OR user_id = $2)`, [id, userId, isAdmin]);
  return { ergebnis: st.length && ["speichert", "fertig"].includes(String(st[0].status)) ? "fertig" : "weg" };
}

// ---------- Bilder ----------

/** Bilder-Übersicht: laufende und fehlgeschlagene Bild-Erzeugungen einer Person, neueste zuerst. */
export async function offeneBilder(userId: number): Promise<Auftrag[]> {
  await aufraeumen();
  return (await q(
    `SELECT ${SPALTEN} FROM auftraege a WHERE a.user_id = $1 AND a.art = 'bild' AND a.status IN ('laeuft', 'speichert', 'fehler') ORDER BY a.gestartet DESC`,
    [userId]
  )) as Auftrag[];
}

/** Bild-Formular: die letzte Bild-Erzeugung (für «Fertig» oder die Fehlermeldung). */
export async function letztesBild(userId: number): Promise<Auftrag | null> {
  const rows = await q(`SELECT ${SPALTEN} FROM auftraege a WHERE a.user_id = $1 AND a.art = 'bild' ORDER BY a.gestartet DESC LIMIT 1`, [userId]);
  return (rows[0] as Auftrag) ?? null;
}

/** Bilder-Übersicht: laufende Nachbesserungen dieser Bilder (von allen) und eigene fehlgeschlagene. */
export async function bildNachbesserungenZu(imageIds: number[], userId: number): Promise<Map<number, Auftrag>> {
  if (!imageIds.length) return new Map();
  const rows = (await q(
    `SELECT ${SPALTEN} FROM auftraege a WHERE a.art = 'bild_nachbessern' AND a.image_id = ANY($1::int[])
       AND (a.status IN ${LAEUFT} OR (a.status = 'fehler' AND a.user_id = $2)) ORDER BY a.gestartet`,
    [imageIds, userId]
  )) as Auftrag[];
  const m = new Map<number, Auftrag>();
  for (const r of rows) if (r.image_id && (!m.has(r.image_id) || r.status === "laeuft")) m.set(r.image_id, r);
  return m;
}

/** Bildseite: laufende Nachbesserung, eigene fehlgeschlagene und eigene frisch beendete (15 Minuten). */
export async function bildNachbessernStand(imageId: number, userId: number): Promise<{ laeuft: Auftrag | null; fehler: Auftrag | null; fertig: Auftrag | null }> {
  await aufraeumen();
  const rows = (await q(
    `SELECT ${SPALTEN} FROM auftraege a WHERE a.art = 'bild_nachbessern' AND a.image_id = $1
       AND (a.status IN ${LAEUFT} OR (a.user_id = $2 AND (a.status = 'fehler' OR (a.status = 'fertig' AND a.beendet > NOW() - INTERVAL '15 minutes'))))
     ORDER BY a.gestartet DESC`,
    [imageId, userId]
  )) as Auftrag[];
  const laeuft = rows.find((r) => r.status === "laeuft") ?? null;
  const neuester = rows.find((r) => r.status !== "laeuft") ?? null;
  return { laeuft, fehler: neuester?.status === "fehler" ? neuester : null, fertig: neuester?.status === "fertig" ? neuester : null };
}

/** Läuft für dieses Bild gerade eine Nachbesserung? (Fassung wechseln ist dann gesperrt.) */
export async function bildNachbessernLaeuft(imageId: number): Promise<boolean> {
  const rows = await q(`SELECT 1 FROM auftraege WHERE art = 'bild_nachbessern' AND image_id = $1 AND status IN ${LAEUFT} LIMIT 1`, [imageId]);
  return rows.length > 0;
}

/** Bild erfolgreich: entstandenes Bild merken (neue Fassung: das Ausgangsbild selbst). */
export async function auftragFertigBild(id: number, ergebnisId: number, notiz?: string | null) {
  await q(
    `UPDATE auftraege SET status = 'fertig', ergebnis_id = $2, notiz = $3, fehler = NULL, beendet = NOW() WHERE id = $1 AND status IN ${LAEUFT}`,
    [id, ergebnisId, notiz ?? null]
  );
}

/** Beim neuen Nachbessern eines Bildes die eigenen fehlgeschlagenen Versuche dazu wegräumen. */
export async function entferneFehlerZuBild(imageId: number, userId: number) {
  await q(`DELETE FROM auftraege WHERE art = 'bild_nachbessern' AND image_id = $1 AND user_id = $2 AND status = 'fehler'`, [imageId, userId]);
}
