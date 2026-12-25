// Entwurf einer Lernseite aus einem Assistenten-Gespräch: Aufbau, Grenzen und Übergabe an «Neue Seite».
// Ohne Datenbank und ohne Schlüssel, darum auch im Browser nutzbar.

/** a, b, c = Zugänge «Mit Unterstützung», «Eigenständig», «Vertiefung»; fach und stufe leer, wenn im Gespräch nicht genannt. */
export type Entwurf = { thema: string; fach: string; stufe: string; kern: string; a: string; b: string; c: string };

/** v = Kennung des Zugangs in lib/achsen.ts (Differenzierung nach Niveau). */
export const ENTWURF_ZUGAENGE = [
  { k: "a", v: "unterstuetzt", buchstabe: "A", name: "Mit Unterstützung" },
  { k: "b", v: "eigenstaendig", buchstabe: "B", name: "Eigenständig" },
  { k: "c", v: "vertiefung", buchstabe: "C", name: "Vertiefung" },
] as const;

// Zusammen mit den Überschriften unter der Grenze von «Aufgaben beschreiben» (2000 Zeichen)
const MAX = { thema: 120, fach: 60, stufe: 80, kern: 1000, a: 270, b: 270, c: 270 } as const;

/** Zu langen Text am letzten Satzende kürzen, sonst am letzten Wort. */
function kuerze(s: string, max: number): string {
  if (s.length <= max) return s;
  const teil = s.slice(0, max);
  const satz = Math.max(teil.lastIndexOf(". "), teil.lastIndexOf("? "), teil.lastIndexOf("! "));
  if (satz > max / 2) return teil.slice(0, satz + 1);
  return `${teil.slice(0, Math.max(teil.lastIndexOf(" "), max / 2) - 1).trimEnd()}…`;
}

const FELDER = { THEMA: "thema", FACH: "fach", STUFE: "stufe", KERNAUFGABE: "kern", A: "a", B: "b", C: "c" } as const;

/** Antwort der KI («THEMA: …», «A: …») lesen; null, wenn Thema, Kernaufgabe oder ein Zugang fehlt. */
export function leseEntwurf(text: string): Entwurf | null {
  const e: Entwurf = { thema: "", fach: "", stufe: "", kern: "", a: "", b: "", c: "" };
  let feld: keyof Entwurf | null = null;
  for (const zeile of text.split("\n")) {
    const m = zeile.match(/^\s*(THEMA|FACH|STUFE|KERNAUFGABE|A|B|C)\s*:\s*(.*)$/);
    if (m) feld = FELDER[m[1] as keyof typeof FELDER];
    const inhalt = (m ? m[2] : zeile).trim();
    if (feld && inhalt) e[feld] = `${e[feld]} ${inhalt}`.trim();
  }
  for (const k of ["fach", "stufe"] as const) if (/^(-|–|unbekannt|nicht genannt|keine angabe)\.?$/i.test(e[k])) e[k] = "";
  for (const k of Object.keys(MAX) as (keyof Entwurf)[]) e[k] = kuerze(e[k], MAX[k]);
  return e.thema && e.kern && e.a && e.b && e.c ? e : null;
}

/** Text für das Feld «Aufgaben beschreiben» in «Neue Seite». */
export const entwurfAlsAufgaben = (e: Entwurf): string =>
  [`Kernaufgabe für alle Zugänge: ${e.kern}`, ...ENTWURF_ZUGAENGE.map((z) => `Zugang «${z.name}»: ${e[z.k]}`)].join("\n");
