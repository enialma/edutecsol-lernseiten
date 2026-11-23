// Überträgt die Designbasis (Standarddesign aus designs/klassisch.css + designs/_funktion.css, Grundgerüst aus
// lib/design-basis.ts) in den statischen Prompt-Generator (public/prompt-generator-v2.html),
// damit kopierte Prompts dieselbe Gestaltung liefern wie die Plattform. Aufruf: node scripts/sync-design-basis.mjs
import { readFileSync, writeFileSync } from "node:fs";
import { ladeDesigns } from "./build-designs.mjs";

const ts = readFileSync("lib/design-basis.ts", "utf8");
const { funktion, designs } = ladeDesigns();
// Gleiche Reihenfolge wie designCss() in lib/designs.ts: Design zuerst, Funktionsregeln danach
const css = `${designs.find((d) => d.id === "klassisch").css}\n${funktion}`;
const skeleton = ts.match(/export const DESIGN_SKELETON = `([\s\S]*?)`;/)[1];

const text = `§DESIGNBASIS (für die Website, zwingend)
- Das erste Style-Element im Head der Seite enthält genau den CSS-Block zwischen CSS-ANFANG und CSS-ENDE, unverändert und vollständig. Es beginnt direkt mit :root{ und enthält keinen Satz aus diesem Prompt. Danach folgt ein zweites Style-Element nur für die themenspezifische Visualisierung und Kleinigkeiten. Keine anderen Farben als die Variablen (--navy, --terra, --ochre, --cream, --ok, --err); keine Schatten, keine Verläufe, keine Emojis als Icons.
CSS-ANFANG
<style>
${css}
</style>
CSS-ENDE
- Baue die Seite nach diesem Grundgerüst (Klassen beibehalten, Inhalte ersetzen, Anzahl Zugänge gemäss Auftrag):
${skeleton}
- Reiter: Klick setzt .active auf dem Reiter und .show auf dem zugehörigen Panel, aria-selected entsprechend; Pfeiltasten wechseln den Reiter.
- Rückmeldung: Eingabefelder werden erst geprüft, wenn die Lernenden auf «Prüfen» klicken (ein Knopf pro Aufgabe wie im Grundgerüst), nie schon beim Tippen, beim Verlassen des Felds oder bei einer Änderung. Dann: richtige Eingabe → Klasse ok auf dem Feld und Text im .feedback (z. B. «Richtig»); falsche → Klasse err und ein Hinweis ohne Lösung. Auswahlaufgaben mit .choices/.choice analog; dort ist der Klick selbst die Antwort.
- Der Aha-Moment des obersten Zugangs steht in einem .aha-Block, der erst nach Klick auf einen .btn erscheint.
- Kontrolle vor der Ausgabe: Das erste Style-Element beginnt mit :root{, davor steht kein Text. Fehlt :root, hat die Seite keine Farben.`;

const file = "public/prompt-generator-v2.html";
let html = readFileSync(file, "utf8");
// Marker muss mit dem bestehenden Block in prompt-generator-v2.html übereinstimmen, daher Text unverändert lassen
const START = "/* DESIGNBASIS-START (automatisch aus lib/design-basis.ts, nicht von Hand ändern) */";
const END = "/* DESIGNBASIS-END */";
const block = `${START}\n  const DESIGNBASIS = ${JSON.stringify(text)};\n  ${END}`;
if (html.includes(START)) {
  html = html.replace(new RegExp(START.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "[\\s\\S]*?" + END.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")), block);
} else {
  // nach dem Beginn des letzten <script>-Blocks einsetzen
  const i = html.lastIndexOf("<script>");
  if (i < 0) throw new Error("Kein <script> gefunden");
  html = html.slice(0, i + 8) + "\n  " + block + html.slice(i + 8);
}
writeFileSync(file, html);
console.log("Designbasis übertragen:", text.length, "Zeichen");
