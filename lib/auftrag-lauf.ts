// Die eigentliche KI-Arbeit der Aufträge, aufgerufen in after() der API-Routen: läuft weiter, wenn der Browser
// geschlossen wird oder sich die Lehrperson abmeldet. Wirft nie, sondern trägt Erfolg oder Fehler im Auftrag ein.
import { BildAbgelehnt, generate, kannBildMitschicken, type GenResult, type KiBild, type Provider } from "./ai";
import { createPage, anzahlNachbesserungen, saveNachbesserung, type PageFull } from "./pages";
import { logGeneration } from "./quota";
import { bildSicherstellen, extractHtml, systemPrompt, titleFromHtml, userPrompt, type BildBeilage, type GenParams } from "./prompt";
import { getImageDaten } from "./images";
import { injectDesignBasis } from "./design-basis";
import { SCHRITTE_NACHBESSERN } from "./format-schritte";
import { mitSchritten, ohneFestes } from "./ausliefern";
import { STANDARD_DESIGN, designWechselbar, istSchritte, type DesignId } from "./designs";
import { NACHBESSERN_SYSTEM, einsetzen, nachbessernRetryUser, nachbessernUser, parseAntwort, pruefeErgebnis } from "./nachbessern";
import { auftragFehler, auftragFertig, laeuftNoch, setFortschritt, sichern } from "./auftraege";

/** Vercel beendet die Funktion nach maxDuration (600 s); wir brechen 20 s vorher selbst ab, gerechnet ab Eingang der Anfrage. */
export const LAUF_BUDGET_MS = 580_000;

/** Zählt empfangene Zeichen und schreibt sie höchstens alle 3 Sekunden in den Auftrag (für die Anzeige in der Sammlung). */
function fortschrittZaehler(auftragId: number) {
  let zeichen = 0;
  let zuletzt = 0;
  return {
    get zeichen() { return zeichen; },
    plus(n: number) {
      zeichen += n;
      if (Date.now() - zuletzt > 3000) {
        zuletzt = Date.now();
        void setFortschritt(auftragId, zeichen).catch(() => {});
      }
    },
  };
}

/** Vom Benutzer abgebrochen (Knopf «Abbrechen»): nichts speichern, keine Fehlermeldung eintragen. */
export class Abgebrochen extends Error {}

/**
 * Steuerung eines Laufs: Abbruch kurz vor dem Ende der Funktionslaufzeit (klare Meldung im Auftrag) und
 * Abbruch durch den Benutzer, den der Lauf alle 2.5 Sekunden in der Datenbank nachschaut.
 */
export function steuerung(auftragId: number, start: number, budgetMs = LAUF_BUDGET_MS) {
  const budget = new AbortController();
  const benutzer = new AbortController();
  const timer = setTimeout(() => budget.abort(), Math.max(5_000, budgetMs - (Date.now() - start)));
  const waechter = setInterval(() => {
    laeuftNoch(auftragId).then((ja) => { if (!ja) benutzer.abort(); }).catch(() => {});
  }, 2500);
  return {
    signal: AbortSignal.any([budget.signal, benutzer.signal]),
    zuLang: () => budget.signal.aborted && !benutzer.signal.aborted,
    abgebrochen: () => benutzer.signal.aborted,
    stop: () => { clearTimeout(timer); clearInterval(waechter); },
  };
}

/**
 * Gewähltes Bild für die KI vorbereiten: Pixelbilder gehen als Bild mit, exakte Zeichnungen als SVG-Quelltext im Prompt.
 * Die Daten kommen aus der Datenbank (nicht vom Browser), deshalb zählen sie nicht zur Grenze für hochgeladene Dateien.
 */
async function bildFuerKi(p: GenParams): Promise<{ bild?: KiBild; beilage?: BildBeilage }> {
  if (!p.bild?.id) return {};
  const d = await getImageDaten(p.bild.id).catch(() => null);
  if (!d) return { beilage: { beigelegt: false } };
  if (d.mime === "image/svg+xml") return { beilage: { beigelegt: false, quelle: Buffer.from(d.data_b64, "base64").toString("utf8") } };
  if (!kannBildMitschicken(d.mime, d.data_b64.length)) return { beilage: { beigelegt: false } };
  return { bild: { mime: d.mime, b64: d.data_b64 }, beilage: { beigelegt: true } };
}

export async function erzeugenLauf(v: {
  auftragId: number; userId: number; provider: Provider; modell: string; params: GenParams;
  material: { name: string; text: string } | null; design: DesignId | null; start: number;
}) {
  let spent: GenResult | null = null;
  const z = fortschrittZaehler(v.auftragId);
  const st = steuerung(v.auftragId, v.start);
  const tKi = Date.now();
  try {
    const schritte = istSchritte(v.design);
    const { bild, beilage } = await bildFuerKi(v.params);
    const rufen = (mitBild: boolean) => generate(v.provider, {
      system: systemPrompt(v.params.typ, schritte),
      user: userPrompt(v.params, v.material, mitBild || !beilage ? beilage : { ...beilage, beigelegt: false }, schritte),
      onDelta: (chunk) => z.plus(chunk.length),
      signal: st.signal,
      model: v.modell || undefined,
      bild: mitBild ? bild : undefined,
    });
    // Nimmt der Anbieter kein Bild an (z. B. ein Modell ohne Bildverständnis), ohne Bild nochmals; der Bildprompt geht dann als Text mit
    const result = await rufen(!!bild).catch((e) => {
      if (e instanceof BildAbgelehnt) return rufen(false);
      throw e;
    }).catch((e) => {
      if (st.abgebrochen()) throw new Abgebrochen();
      if (st.zuLang()) {
        const secs = Math.max(1, Math.round((Date.now() - tKi) / 1000));
        throw new Error(`Das Modell ist zu langsam: nach ${secs} s erst ${z.zeichen.toLocaleString("de-CH")} Zeichen (${Math.round(z.zeichen / secs)} Zeichen/s). Bitte eine andere KI wählen oder das Thema enger fassen.`);
      }
      throw e;
    });
    spent = result;
    if (result.stopReason === "refusal") throw new Error("Das Modell hat die Anfrage abgelehnt.");
    // Fehlt das eingebundene Bild in der Antwort, setzt bildSicherstellen es vor den Zugängen ein
    const html = bildSicherstellen(schritte ? mitSchritten(extractHtml(result.text)) : injectDesignBasis(extractHtml(result.text), v.design ?? STANDARD_DESIGN), v.params);
    if (!/<html[\s>]/i.test(html) || !/<\/html>/i.test(html)) {
      throw new Error(result.stopReason === "max_tokens" ? "Die Antwort wurde abgeschnitten (zu lang). Bitte das Thema enger fassen." : "Die Antwort enthielt keine vollständige HTML-Seite.");
    }
    const notiz = html.match(/<!--\s*NOTIZ:\s*([\s\S]*?)-->/i)?.[1]?.trim() ?? null;
    const title = titleFromHtml(html, v.params.thema || v.params.fach);
    // Ab hier lässt sich nicht mehr abbrechen; wurde schon abgebrochen, wird nichts gespeichert
    if (!(await sichern(v.auftragId))) throw new Abgebrochen();
    const pageId = await createPage({
      userId: v.userId, title, fach: v.params.fach, stufe: v.params.stufe, thema: v.params.thema, params: v.params,
      materialName: v.material?.name || null, provider: result.provider, model: result.model,
      inputTokens: result.inputTokens, outputTokens: result.outputTokens, durationMs: Date.now() - v.start, html, notiz,
      // Design nur speichern, wenn die Seite den austauschbaren Block hat (sonst liesse es sich nicht wechseln)
      design: v.design && designWechselbar(html) ? v.design : null,
    });
    await logGeneration({ userId: v.userId, ...result, ok: true });
    spent = null;
    await auftragFertig(v.auftragId, pageId);
  } catch (e) {
    // Kosten sind angefallen, die Seite ist aber unbrauchbar: protokollieren, ohne das Kontingent zu belasten
    // (bei einem Abbruch hat /api/auftraege/abbrechen den Anteil am Kontingent schon eingetragen)
    if (spent) await logGeneration({ userId: v.userId, ...spent, ok: false }).catch(() => {});
    if (e instanceof Abgebrochen || st.abgebrochen()) return;
    const msg = e instanceof Error ? e.message : String(e);
    console.error("erzeugen fehlgeschlagen", e);
    await auftragFehler(v.auftragId, msg).catch((err) => console.error("Auftrag nicht aktualisiert", err));
  } finally {
    st.stop();
  }
}

export async function nachbessernLauf(v: {
  auftragId: number; userId: number; page: PageFull; auftrag: string; provider: Provider; limit: number | null; grenzeErreicht: string; start: number;
}) {
  const spent = { inputTokens: 0, outputTokens: 0, model: "" };
  const z = fortschrittZaehler(v.auftragId);
  const st = steuerung(v.auftragId, v.start);
  // Format «Schritt für Schritt»: festes CSS und Skript gehen nicht an die KI und werden danach wieder eingesetzt
  const schritte = istSchritte(v.page.design);
  const html = schritte ? ohneFestes(v.page.html) : v.page.html;

  async function rufen(user: string): Promise<GenResult> {
    const r = await generate(v.provider, { system: schritte ? `${NACHBESSERN_SYSTEM}\n\n${SCHRITTE_NACHBESSERN}` : NACHBESSERN_SYSTEM, user, onDelta: (chunk) => z.plus(chunk.length), signal: st.signal }).catch((e) => {
      if (st.abgebrochen()) throw new Abgebrochen();
      if (st.zuLang()) throw new Error("Das Nachbessern hat zu lange gedauert. Bitte den Auftrag kürzer oder enger fassen.");
      throw e;
    });
    spent.inputTokens += r.inputTokens;
    spent.outputTokens += r.outputTokens;
    spent.model = r.model;
    if (r.stopReason === "refusal") throw new Error("Das Modell hat den Auftrag abgelehnt.");
    if (r.stopReason === "max_tokens") throw new Error("Die Antwort wurde abgeschnitten. Bitte den Auftrag in kleinere Schritte aufteilen.");
    return r;
  }

  try {
    let r = await rufen(nachbessernUser(html, v.auftrag));
    let antwort = parseAntwort(r.text);
    if (!antwort.bloecke.length) {
      throw new Error(antwort.abgelehnt ? `Die KI hat den Auftrag nicht umgesetzt: ${antwort.abgelehnt}` : "Die KI hat keine Änderungen geliefert. Bitte den Auftrag genauer formulieren.");
    }
    let ergebnis = einsetzen(html, antwort.bloecke);
    if ("probleme" in ergebnis) {
      // Zweiter Versuch mit den Stellen, die nicht genau passten
      r = await rufen(nachbessernRetryUser(html, v.auftrag, r.text, ergebnis.probleme));
      antwort = parseAntwort(r.text);
      ergebnis = antwort.bloecke.length ? einsetzen(html, antwort.bloecke) : { probleme: ["keine Blöcke"] };
      if ("probleme" in ergebnis) throw new Error("Die Änderungen liessen sich nicht sicher in die Seite einsetzen. Die Seite ist unverändert. Bitte den Auftrag anders oder in kleineren Schritten formulieren.");
    }
    const fehler = pruefeErgebnis(html, ergebnis.html);
    if (fehler) throw new Error(`${fehler} Die Seite ist unverändert.`);

    // Ab hier lässt sich nicht mehr abbrechen; wurde schon abgebrochen, bleibt die Seite unverändert
    if (!(await sichern(v.auftragId))) throw new Abgebrochen();
    const ok = await saveNachbesserung({
      id: v.page.id, altHtml: v.page.html, neuHtml: schritte ? mitSchritten(ergebnis.html) : ergebnis.html, auftrag: v.auftrag, provider: v.provider, model: spent.model,
      inputTokens: spent.inputTokens, outputTokens: spent.outputTokens, limit: v.limit,
    });
    if (!ok) {
      if (v.limit !== null && (await anzahlNachbesserungen(v.page.id)) >= v.limit) throw new Error(v.grenzeErreicht);
      throw new Error("Die Seite wurde in der Zwischenzeit geändert. Bitte nochmals nachbessern.");
    }
    await logGeneration({ userId: v.userId, provider: v.provider, model: spent.model, inputTokens: spent.inputTokens, outputTokens: spent.outputTokens, ok: true, nachbessern: true });
    spent.inputTokens = spent.outputTokens = 0;
    const n = antwort.bloecke.length;
    await auftragFertig(v.auftragId, v.page.id, antwort.notiz ?? `${n} ${n === 1 ? "Änderung" : "Änderungen"} eingesetzt.`);
  } catch (e) {
    // Kosten protokollieren, auch wenn nichts gespeichert wurde (zählt nicht zum Kontingent, auch nicht beim Abbruch)
    if (spent.inputTokens || spent.outputTokens) await logGeneration({ userId: v.userId, provider: v.provider, ...spent, ok: false, nachbessern: true }).catch(() => {});
    if (e instanceof Abgebrochen || st.abgebrochen()) return;
    const msg = e instanceof Error ? e.message : String(e);
    console.error("nachbessern fehlgeschlagen", e);
    await auftragFehler(v.auftragId, msg).catch((err) => console.error("Auftrag nicht aktualisiert", err));
  } finally {
    st.stop();
  }
}
