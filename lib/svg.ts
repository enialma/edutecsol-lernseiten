// Vektorgrafiken (SVG) aus der Text-KI sicher machen, bevor sie als Bild gespeichert werden (Bildart «Mathematische
// Zeichnung, exakt»). Ein SVG kann Skripte und Links enthalten; die werden entfernt. Ausgeliefert wird zusätzlich mit
// einer strengen Content-Security-Policy (SVG_HEADERS), damit auch Übersehenes nicht ausgeführt wird.

/** Zusätzliche Kopfzeilen beim Ausliefern eines SVG: keine Skripte, keine externen Inhalte. */
export const SVG_HEADERS: Record<string, string> = {
  "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; img-src data:; sandbox",
  "X-Content-Type-Options": "nosniff",
};

export const MAX_SVG_BYTES = 400_000;

/** Erstes vollständiges <svg>…</svg> aus einer KI-Antwort (auch innerhalb eines Codeblocks). */
export function svgAusAntwort(text: string): string | null {
  // Manche Modelle (Qwen bei Infomaniak) schreiben ihr Nachdenken als <think>…</think> mit, eventuell mit Entwürfen
  const m = text.replace(/<think>[\s\S]*?<\/think>/gi, "").match(/<svg[\s>][\s\S]*<\/svg>/i);
  return m ? m[0] : null;
}

/** Entfernt alles Ausführbare und Externe; ergänzt xmlns. Liefert null, wenn kein brauchbares SVG übrig bleibt. */
export function svgBereinigen(svg: string): string | null {
  let s = svg
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<\?[\s\S]*?\?>/g, "")
    .replace(/<!DOCTYPE[\s\S]*?>/gi, "")
    .replace(/<(script|foreignObject|iframe|object|embed|audio|video|canvas|image|a)\b[\s\S]*?<\/\1\s*>/gi, "")
    .replace(/<(script|foreignObject|iframe|object|embed|audio|video|canvas|image|a)\b[^>]*\/?>/gi, "")
    // Ereignis-Attribute (onload, onclick …)
    .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    // Links und Verweise nach aussen (href, xlink:href, src); interne Verweise (#id) bleiben
    .replace(/\s(?:xlink:)?href\s*=\s*("(?!#)[^"]*"|'(?!#)[^']*')/gi, "")
    .replace(/\ssrc\s*=\s*("[^"]*"|'[^']*')/gi, "")
    // externe Adressen in CSS und Attributen
    .replace(/url\(\s*['"]?(?!#)[^)]*\)/gi, "none")
    .replace(/@import[^;]*;?/gi, "")
    .replace(/javascript:/gi, "");
  if (!/^<svg[\s>]/i.test(s.trim()) || !/<\/svg>\s*$/i.test(s.trim())) return null;
  if (!/\sxmlns\s*=/.test(s.slice(0, s.indexOf(">")))) s = s.replace(/^<svg/i, '<svg xmlns="http://www.w3.org/2000/svg"');
  if (Buffer.byteLength(s, "utf8") > MAX_SVG_BYTES) return null;
  return s.trim();
}
