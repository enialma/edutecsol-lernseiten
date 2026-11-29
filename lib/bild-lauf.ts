// KI-Arbeit der Bild-Aufträge (Erzeugen und Nachbessern), aufgerufen in after() von /api/bilder: läuft weiter, wenn der
// Browser geschlossen wird. Wirft nie, sondern trägt Erfolg oder Fehler im Auftrag ein. Abbrechen kostet bei Bildern nichts.
import { editImage, generateImage, type ImageProvider, type ImageResult, type Quality } from "./imagegen";
import { createImage, saveBildFassung, type ImageFull } from "./images";
import { SVG_SYSTEM, promptForModel, svgAuftrag, svgFlaeche, titleFor, type BildState } from "./bildprompt";
import { generate, type GenResult, type Provider } from "./ai";
import { svgAusAntwort, svgBereinigen } from "./svg";
import { logGeneration } from "./quota";
import { auftragFehler, auftragFertigBild, setFortschritt, sichern } from "./auftraege";
import { Abgebrochen, steuerung } from "./auftrag-lauf";

/** /api/bilder hat maxDuration 300 s; der Lauf bricht 20 s vorher selbst ab, gerechnet ab Eingang der Anfrage. */
export const BILD_BUDGET_MS = 280_000;

/** Höchstens so viele Nachbesserungen als Fassung pro Bild (Admins ohne Grenze). */
export const MAX_BILD_NACHBESSERUNGEN = 7;

const zuLangText = "Das Bild hat zu lange gedauert. Bitte nochmals versuchen, eventuell mit Qualität «Standard».";

export async function bildLauf(v: { auftragId: number; userId: number; provider: ImageProvider; state: BildState; quality: Quality; start: number }) {
  const st = steuerung(v.auftragId, v.start, BILD_BUDGET_MS);
  let spent: ImageResult | null = null;
  try {
    const prompt = promptForModel(v.state);
    const r = await generateImage({ provider: v.provider, prompt, format: v.state.format, quality: v.quality, signal: st.signal }).catch((e) => {
      if (st.abgebrochen()) throw new Abgebrochen();
      if (st.zuLang()) throw new Error(zuLangText);
      throw e;
    });
    spent = r;
    // Ab hier lässt sich nicht mehr abbrechen; wurde schon abgebrochen, wird nichts gespeichert
    if (!(await sichern(v.auftragId))) throw new Abgebrochen();
    const id = await createImage({
      userId: v.userId, title: titleFor(v.state), einsatz: v.state.e, thema: v.state.thema || null, params: v.state, prompt,
      provider: r.provider, model: r.model, size: r.size, quality: v.quality,
      inputTokens: r.inputTokens, outputTokens: r.outputTokens, durationMs: Date.now() - v.start, mime: r.mime, dataB64: r.b64,
    });
    await logGeneration({ userId: v.userId, provider: "bild", model: `${r.provider}/${r.model}`, inputTokens: r.inputTokens, outputTokens: r.outputTokens, ok: true });
    spent = null;
    await auftragFertigBild(v.auftragId, id);
  } catch (e) {
    // Bild erzeugt, aber nicht gespeichert (Abbruch oder Fehler): nur protokollieren, zählt nicht zum Kontingent
    if (spent) await logGeneration({ userId: v.userId, provider: "bild", model: `${spent.provider}/${spent.model}`, inputTokens: spent.inputTokens, outputTokens: spent.outputTokens, ok: false }).catch(() => {});
    if (e instanceof Abgebrochen || st.abgebrochen()) return;
    console.error("bild erzeugen fehlgeschlagen", e);
    await auftragFehler(v.auftragId, e instanceof Error ? e.message : String(e)).catch((err) => console.error("Auftrag nicht aktualisiert", err));
  } finally {
    st.stop();
  }
}

/**
 * Nachbessern: als neue Fassung desselben Bildes (gleicher Bildlink, höchstens 7) oder als eigenes Bild mit eigenem Link
 * (Variante wie früher, ohne Grenze). Jede gelungene Nachbesserung zählt 1 Bild im Kontingent.
 */
export async function bildNachbessernLauf(v: {
  auftragId: number; userId: number; parent: ImageFull; instruction: string; quality: Quality; alsBild: boolean; limit: number | null; start: number;
}) {
  const st = steuerung(v.auftragId, v.start, BILD_BUDGET_MS);
  let spent: ImageResult | null = null;
  try {
    const r = await editImage({
      b64: v.parent.data_b64, mime: v.parent.mime, instruction: v.instruction, context: v.parent.prompt,
      size: v.parent.size || "1536x1024", quality: v.quality, signal: st.signal,
    }).catch((e) => {
      if (st.abgebrochen()) throw new Abgebrochen();
      if (st.zuLang()) throw new Error(zuLangText);
      throw e;
    });
    spent = r;
    if (!(await sichern(v.auftragId))) throw new Abgebrochen();
    let ergebnis: number;
    let notiz: string;
    if (v.alsBild) {
      ergebnis = await createImage({
        userId: v.userId, title: v.parent.title, einsatz: v.parent.einsatz, thema: v.parent.thema, params: v.parent.params, prompt: v.parent.prompt,
        instruction: v.instruction, parentId: v.parent.parent_id ?? v.parent.id, provider: r.provider, model: r.model, size: r.size, quality: v.quality,
        inputTokens: r.inputTokens, outputTokens: r.outputTokens, durationMs: Date.now() - v.start, mime: r.mime, dataB64: r.b64,
      });
      notiz = "Als eigenes Bild mit eigenem Bildlink gespeichert.";
    } else {
      const ok = await saveBildFassung({
        id: v.parent.id, instruction: v.instruction, mime: r.mime, dataB64: r.b64, size: r.size, provider: r.provider, model: r.model,
        quality: v.quality, inputTokens: r.inputTokens, outputTokens: r.outputTokens, limit: v.limit,
      });
      if (!ok) throw new Error(`Dieses Bild wurde schon ${MAX_BILD_NACHBESSERUNGEN}-mal nachgebessert. Speichere die Nachbesserung als eigenes Bild oder verwende eine frühere Fassung.`);
      ergebnis = v.parent.id;
      notiz = "Neue Fassung gespeichert, der Bildlink zeigt jetzt diese.";
    }
    await logGeneration({ userId: v.userId, provider: "bild", model: `${r.provider}/${r.model}`, inputTokens: r.inputTokens, outputTokens: r.outputTokens, ok: true });
    spent = null;
    await auftragFertigBild(v.auftragId, ergebnis, notiz);
  } catch (e) {
    if (spent) await logGeneration({ userId: v.userId, provider: "bild", model: `${spent.provider}/${spent.model}`, inputTokens: spent.inputTokens, outputTokens: spent.outputTokens, ok: false }).catch(() => {});
    if (e instanceof Abgebrochen || st.abgebrochen()) return;
    console.error("bild nachbessern fehlgeschlagen", e);
    await auftragFehler(v.auftragId, e instanceof Error ? e.message : String(e)).catch((err) => console.error("Auftrag nicht aktualisiert", err));
  } finally {
    st.stop();
  }
}

/**
 * Exakte Zeichnung (Test): Die Text-KI schreibt die Grafik als SVG; gespeichert wird sie als Bild (image/svg+xml).
 * Zählt wie ein Bild 1 im Bild-Kontingent. Abbrechen kostet nichts.
 */
export async function bildSvgLauf(v: { auftragId: number; userId: number; provider: Provider; state: BildState; start: number }) {
  const st = steuerung(v.auftragId, v.start, BILD_BUDGET_MS);
  let spent: GenResult | null = null;
  let zeichen = 0;
  let zuletzt = 0;
  try {
    const auftrag = svgAuftrag(v.state);
    const r = await generate(v.provider, {
      system: SVG_SYSTEM, user: auftrag, signal: st.signal,
      onDelta: (chunk) => {
        zeichen += chunk.length;
        if (Date.now() - zuletzt > 3000) { zuletzt = Date.now(); void setFortschritt(v.auftragId, zeichen).catch(() => {}); }
      },
    }).catch((e) => {
      if (st.abgebrochen()) throw new Abgebrochen();
      if (st.zuLang()) throw new Error("Die Zeichnung hat zu lange gedauert. Bitte die Beschreibung kürzer fassen.");
      throw e;
    });
    spent = r;
    if (r.stopReason === "refusal") throw new Error("Die KI hat die Zeichnung abgelehnt.");
    const roh = svgAusAntwort(r.text);
    if (!roh) throw new Error(r.stopReason === "max_tokens" ? "Die Zeichnung wurde abgeschnitten (zu umfangreich). Bitte einfacher beschreiben." : "Die KI hat keine gültige Zeichnung geliefert. Bitte nochmals versuchen.");
    const svg = svgBereinigen(roh);
    if (!svg) throw new Error("Die Zeichnung liess sich nicht sicher übernehmen. Bitte nochmals versuchen.");
    if (!(await sichern(v.auftragId))) throw new Abgebrochen();
    const { w, h } = svgFlaeche(v.state.format);
    const id = await createImage({
      userId: v.userId, title: titleFor(v.state), einsatz: v.state.e, thema: v.state.thema || null, params: v.state, prompt: auftrag,
      provider: r.provider, model: r.model, size: `${w}x${h}`, quality: "svg",
      inputTokens: r.inputTokens, outputTokens: r.outputTokens, durationMs: Date.now() - v.start,
      mime: "image/svg+xml", dataB64: Buffer.from(svg, "utf8").toString("base64"),
    });
    await logGeneration({ userId: v.userId, provider: "bild", model: `${r.provider}/${r.model}`, inputTokens: r.inputTokens, outputTokens: r.outputTokens, ok: true });
    spent = null;
    await auftragFertigBild(v.auftragId, id);
  } catch (e) {
    if (spent) await logGeneration({ userId: v.userId, provider: "bild", model: `${spent.provider}/${spent.model}`, inputTokens: spent.inputTokens, outputTokens: spent.outputTokens, ok: false }).catch(() => {});
    if (e instanceof Abgebrochen || st.abgebrochen()) return;
    console.error("svg-zeichnung fehlgeschlagen", e);
    await auftragFehler(v.auftragId, e instanceof Error ? e.message : String(e)).catch((err) => console.error("Auftrag nicht aktualisiert", err));
  } finally {
    st.stop();
  }
}
