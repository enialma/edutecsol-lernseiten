// Festes CSS und Skript für Seiten im Format «Schritt für Schritt» (nur Server). Gespeichert wird die Seite mit CSS und
// Skript, aber ohne eingebettete Schrift; beim Ausliefern kommt immer der aktuelle Stand samt Schrift hinein.
import { designCss, istSchritte, mitSeitenDesign } from "./designs";
import { SCHRITTE_JS, SCHRITTE_SCHRIFT } from "./schritte.generated";

const CSS_BLOCK = /<style\s+id=["']lw-basis["'][^>]*>[\s\S]*?<\/style>/i;
const JS_BLOCK = /<script\s+id=["']lw-ablauf["'][^>]*>[\s\S]*?<\/script>\s*/gi;
const SCHRIFT_CSS = `@font-face{font-family:"Source Serif 4";src:url(data:font/woff2;base64,${SCHRITTE_SCHRIFT}) format("woff2");font-weight:500;font-display:swap}\n`;

function setze(html: string, css: string, js: string): string {
  const style = `<style id="lw-basis">\n${css}\n</style>`;
  let out = html.replace(JS_BLOCK, "");
  if (CSS_BLOCK.test(out)) out = out.replace(CSS_BLOCK, () => style);
  else {
    const h = out.match(/<head[^>]*>/i);
    out = h ? out.replace(h[0], () => `${h[0]}\n${style}`) : style + out;
  }
  const script = `<script id="lw-ablauf">\n${js}\n</script>\n`;
  const i = out.search(/<\/body>/i);
  if (i >= 0) return out.slice(0, i) + script + out.slice(i);
  const j = out.search(/<\/html>/i);
  return j >= 0 ? out.slice(0, j) + script + out.slice(j) : out + script;
}

/** Frisch erzeugte oder nachgebesserte Seite: CSS und Ablauf-Skript einsetzen (ohne Schrift). */
export function mitSchritten(html: string): string {
  return setze(html, designCss("schritte"), SCHRITTE_JS);
}

/** Für das Nachbessern: Platzhalter statt CSS und Skript. */
export function ohneFestes(html: string): string {
  return setze(html, "/* fest */", "/* fest */");
}

/** HTML für Vorschau, Freigabelink, Download und SCORM: aktuelles Design der Seite einsetzen. */
export function ausgeliefert(html: string, design: string | null): string {
  return design && istSchritte(design) ? setze(html, SCHRIFT_CSS + designCss(design), SCHRITTE_JS) : mitSeitenDesign(html, design);
}
