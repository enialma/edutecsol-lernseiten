// Exakte Zeichnungen (SVG) als PDF ausgeben: Viele Lehrpersonen können SVG-Dateien nicht öffnen, ein PDF schon.
// Gespeichert bleibt das SVG (Anzeige in der App und Bildlink für Lernseiten); umgerechnet wird beim Herunterladen.
// Die PDF-Bibliothek (pdfkit + svg-to-pdfkit) kennt zwei Dinge nicht, die die KI oft schreibt:
// - <style>-Blöcke mit Klassen: werden vorher als style-Attribut direkt an die Elemente geschrieben
// - paint-order="stroke" (weisser Rand hinter Beschriftungen): die Beschriftung wird zweimal gezeichnet,
//   zuerst mit Rand, darüber ohne Rand
// Schriften: DejaVu aus assets/fonts (auf Vercel gibt es keine Systemschriften), mit Umlauten, Griechisch und Mathe-Zeichen.
import path from "node:path";
import PDFDocument from "pdfkit";
import SVGtoPDF from "svg-to-pdfkit";
import { parse, type HTMLElement } from "node-html-parser";

const SCHRIFTEN = {
  serif: "DejaVuSerif.ttf",
  "serif-kursiv": "DejaVuSerif-Italic.ttf",
  "serif-fett": "DejaVuSerif-Bold.ttf",
  sans: "DejaVuSans.ttf",
  "sans-kursiv": "DejaVuSans-Oblique.ttf",
  "sans-fett": "DejaVuSans-Bold.ttf",
} as const;
const schriftPfad = (datei: string) => path.join(process.cwd(), "assets", "fonts", datei);

/** SVG-Schriftfamilie → registrierte Schrift (Serif für Georgia/Times, sonst Sans). */
function schriftFuer(family: string, bold: boolean, italic: boolean): keyof typeof SCHRIFTEN {
  const f = (family || "").toLowerCase();
  const serif = /georgia|times|cambria|garamond|palatino|serif/.test(f.replace(/sans-serif/g, ""));
  const art = serif ? "serif" : "sans";
  return bold ? `${art}-fett` : italic ? `${art}-kursiv` : art;
}

/** Spezifität eines einfachen Selektors (ids, Klassen/Attribute, Elemente), für die Reihenfolge der CSS-Regeln. */
function spezifitaet(sel: string): number {
  const ids = (sel.match(/#[\w-]+/g) ?? []).length;
  const klassen = (sel.match(/\.[\w-]+|\[[^\]]*\]|:[\w-]+/g) ?? []).length;
  const elemente = (sel.replace(/#[\w-]+|\.[\w-]+|\[[^\]]*\]|:[\w-]+/g, " ").match(/[a-zA-Z][\w-]*/g) ?? []).length;
  return ids * 10_000 + klassen * 100 + elemente;
}

/** <style>-Regeln als style-Attribut an die passenden Elemente schreiben (Inline-Stile behalten Vorrang). */
function cssEinbetten(root: HTMLElement) {
  const styles = root.querySelectorAll("style");
  if (!styles.length) return;
  const css = styles.map((s) => s.textContent).join("\n").replace(/\/\*[\s\S]*?\*\//g, "").replace(/@[^{;]+;/g, "");
  const regeln: { sel: string; decl: string; spez: number; nr: number }[] = [];
  let nr = 0;
  for (const m of css.matchAll(/([^{}@]+)\{([^{}]*)\}/g)) {
    const decl = m[2].trim().replace(/;?\s*$/, "");
    if (!decl) continue;
    for (const sel of m[1].split(",").map((x) => x.trim()).filter(Boolean)) regeln.push({ sel, decl, spez: spezifitaet(sel), nr: nr++ });
  }
  regeln.sort((a, b) => a.spez - b.spez || a.nr - b.nr);
  const zusatz = new Map<HTMLElement, string[]>();
  for (const r of regeln) {
    let treffer: HTMLElement[] = [];
    try { treffer = root.querySelectorAll(r.sel); } catch { continue; }
    for (const el of treffer) zusatz.set(el, [...(zusatz.get(el) ?? []), r.decl]);
  }
  for (const [el, decls] of zusatz) {
    const eigen = el.getAttribute("style");
    el.setAttribute("style", [...decls, eigen].filter(Boolean).join(";"));
  }
  for (const s of styles) s.remove();
}

/** Wert einer Eigenschaft am Element (style-Attribut vor Attribut), ohne Vererbung. */
function eigenschaft(el: HTMLElement, name: string): string | undefined {
  const style = el.getAttribute("style") ?? "";
  const m = style.match(new RegExp(`(?:^|;)\\s*${name}\\s*:\\s*([^;]+)`, "i"));
  return m ? m[1].trim() : el.getAttribute(name) ?? undefined;
}

/** Wert mit Vererbung über die Eltern-Elemente. */
function geerbt(el: HTMLElement, name: string): string | undefined {
  for (let e: HTMLElement | null = el; e && e.tagName; e = e.parentNode as HTMLElement | null) {
    const v = eigenschaft(e, name);
    if (v !== undefined && v !== "inherit") return v;
  }
  return undefined;
}

/** paint-order="stroke": zuerst eine Kopie mit Rand, darüber das Original ohne Rand. */
function randZuerst(root: HTMLElement) {
  for (const text of root.querySelectorAll("text")) {
    const po = geerbt(text, "paint-order");
    if (!po || !/^\s*stroke/i.test(po)) continue;
    const stroke = geerbt(text, "stroke");
    if (!stroke || stroke === "none") continue;
    text.insertAdjacentHTML("beforebegin", text.toString());
    for (const el of [text, ...text.querySelectorAll("*")]) {
      el.setAttribute("stroke", "none");
      const style = el.getAttribute("style");
      if (style) el.setAttribute("style", `${style};stroke:none`);
    }
  }
}

/** Breite und Höhe der Zeichnung in px (viewBox, sonst width/height, sonst 1280 × 720). */
function flaeche(svg: HTMLElement): { w: number; h: number } {
  const vb = (svg.getAttribute("viewBox") ?? "").trim().split(/[\s,]+/).map(Number);
  if (vb.length === 4 && vb[2] > 0 && vb[3] > 0) return { w: vb[2], h: vb[3] };
  const w = parseFloat(svg.getAttribute("width") ?? ""), h = parseFloat(svg.getAttribute("height") ?? "");
  return w > 0 && h > 0 ? { w, h } : { w: 1280, h: 720 };
}

/** Bereitet ein (bereits bereinigtes) SVG für die PDF-Umrechnung vor. Exportiert für Tests. */
export function svgFuerPdf(svgText: string): { svg: string; w: number; h: number } {
  const root = parse(svgText, { lowerCaseTagName: false, comment: false, voidTag: { closingSlash: true } });
  const svg = root.querySelector("svg");
  if (!svg) throw new Error("Keine gültige Zeichnung.");
  cssEinbetten(root);
  randZuerst(root);
  return { svg: svg.toString(), ...flaeche(svg) };
}

/** PDF in Zeichnungsgrösse (1 px = 0.75 pt, also 1280 × 720 px ≈ 33.9 × 19 cm), Linien und Schrift als Vektoren. */
export async function svgZuPdf(svgText: string, titel: string): Promise<Buffer> {
  const { svg, w, h } = svgFuerPdf(svgText);
  const breite = w * 0.75, hoehe = h * 0.75;
  // Eigene Schrift statt Helvetica: pdfkit lädt dann keine eingebauten Schriftdateien
  const doc = new PDFDocument({ size: [breite, hoehe], margin: 0, font: schriftPfad(SCHRIFTEN.sans), info: { Title: titel, Creator: "Lernwege" } });
  for (const [name, datei] of Object.entries(SCHRIFTEN)) doc.registerFont(name, schriftPfad(datei));
  const teile: Buffer[] = [];
  doc.on("data", (b: Buffer) => teile.push(b));
  const fertig = new Promise<Buffer>((ok, fehler) => {
    doc.on("end", () => ok(Buffer.concat(teile)));
    doc.on("error", fehler);
  });
  SVGtoPDF(doc, svg, 0, 0, {
    width: breite, height: hoehe, preserveAspectRatio: "xMidYMid meet", assumePt: false,
    fontCallback: (family: string, bold: boolean, italic: boolean) => schriftFuer(family, bold, italic),
    warningCallback: () => {},
  });
  doc.end();
  return fertig;
}
