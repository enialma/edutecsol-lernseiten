// Die eigentliche KI-Arbeit der Aufträge, aufgerufen in after() der API-Routen: läuft weiter, wenn der Browser
// geschlossen wird oder sich die Lehrperson abmeldet. Wirft nie, sondern trägt Erfolg oder Fehler im Auftrag ein.
import { generate, type GenResult, type Provider } from "./ai";
import { createPage, anzahlNachbesserungen, saveNachbesserung, type PageFull } from "./pages";
import { logGeneration } from "./quota";
import { extractHtml, systemPrompt, titleFromHtml, userPrompt, type GenParams } from "./prompt";
import { injectDesignBasis } from "./design-basis";
import { STANDARD_DESIGN, designWechselbar, type DesignId } from "./designs";
import { NACHBESSERN_SYSTEM, einsetzen, nachbessernRetryUser, nachbessernUser, parseAntwort, pruefeErgebnis } from "./nachbessern";
import { auftragFehler, auftragFertig, setFortschritt } from "./auftraege";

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

/** Abbruch kurz vor dem Ende der Funktionslaufzeit, damit eine klare Meldung im Auftrag landet. */
function zeitbudget(start: number) {
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), Math.max(5_000, LAUF_BUDGET_MS - (Date.now() - start)));
  return { signal: ac.signal, stop: () => clearTimeout(timer) };
}

export async function erzeugenLauf(v: {
  auftragId: number; userId: number; provider: Provider; modell: string; params: GenParams;
  material: { name: string; text: string } | null; design: DesignId | null; start: number;
}) {
  let spent: GenResult | null = null;
  const z = fortschrittZaehler(v.auftragId);
  const budget = zeitbudget(v.start);
  const tKi = Date.now();
  try {
    const result = await generate(v.provider, {
      system: systemPrompt(v.params.typ),
      user: userPrompt(v.params, v.material),
      onDelta: (chunk) => z.plus(chunk.length),
      signal: budget.signal,
      model: v.modell || undefined,
    }).catch((e) => {
      if (budget.signal.aborted) {
        const secs = Math.max(1, Math.round((Date.now() - tKi) / 1000));
        throw new Error(`Das Modell ist zu langsam: nach ${secs} s erst ${z.zeichen.toLocaleString("de-CH")} Zeichen (${Math.round(z.zeichen / secs)} Zeichen/s). Bitte eine andere KI wählen oder das Thema enger fassen.`);
      }
      throw e;
    });
    spent = result;
    if (result.stopReason === "refusal") throw new Error("Das Modell hat die Anfrage abgelehnt.");
    const html = injectDesignBasis(extractHtml(result.text), v.design ?? STANDARD_DESIGN);
    if (!/<html[\s>]/i.test(html) || !/<\/html>/i.test(html)) {
      throw new Error(result.stopReason === "max_tokens" ? "Die Antwort wurde abgeschnitten (zu lang). Bitte das Thema enger fassen." : "Die Antwort enthielt keine vollständige HTML-Seite.");
    }
    const notiz = html.match(/<!--\s*NOTIZ:\s*([\s\S]*?)-->/i)?.[1]?.trim() ?? null;
    const title = titleFromHtml(html, v.params.thema || v.params.fach);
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
    const msg = e instanceof Error ? e.message : String(e);
    console.error("erzeugen fehlgeschlagen", e);
    // Kosten sind angefallen, die Seite ist aber unbrauchbar: protokollieren, ohne das Kontingent zu belasten
    if (spent) await logGeneration({ userId: v.userId, ...spent, ok: false }).catch(() => {});
    await auftragFehler(v.auftragId, msg).catch((err) => console.error("Auftrag nicht aktualisiert", err));
  } finally {
    budget.stop();
  }
}

export async function nachbessernLauf(v: {
  auftragId: number; userId: number; page: PageFull; auftrag: string; provider: Provider; limit: number | null; grenzeErreicht: string; start: number;
}) {
  const spent = { inputTokens: 0, outputTokens: 0, model: "" };
  const z = fortschrittZaehler(v.auftragId);
  const budget = zeitbudget(v.start);
  const html = v.page.html;

  async function rufen(user: string): Promise<GenResult> {
    const r = await generate(v.provider, { system: NACHBESSERN_SYSTEM, user, onDelta: (chunk) => z.plus(chunk.length), signal: budget.signal }).catch((e) => {
      if (budget.signal.aborted) throw new Error("Das Nachbessern hat zu lange gedauert. Bitte den Auftrag kürzer oder enger fassen.");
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

    const ok = await saveNachbesserung({
      id: v.page.id, altHtml: html, neuHtml: ergebnis.html, auftrag: v.auftrag, provider: v.provider, model: spent.model,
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
    const msg = e instanceof Error ? e.message : String(e);
    console.error("nachbessern fehlgeschlagen", e);
    // Kosten protokollieren, auch wenn nichts gespeichert wurde
    if (spent.inputTokens || spent.outputTokens) await logGeneration({ userId: v.userId, provider: v.provider, ...spent, ok: false, nachbessern: true }).catch(() => {});
    await auftragFehler(v.auftragId, msg).catch((err) => console.error("Auftrag nicht aktualisiert", err));
  } finally {
    budget.stop();
  }
}
