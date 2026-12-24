// Die Assistenten im Bereich «Assistent»: Namen, Vorschläge und Grenzen (ohne Datenbank und ohne Regeln für die KI,
// darum auch im Browser nutzbar). Die Regeln stehen serverseitig in lib/assistent.ts.

export type BotId = "fall";

export type Bot = {
  id: BotId;
  name: string;
  /** Kurzbeschreibung auf der Kachel. */
  note: string;
  /** Einleitung im leeren Gespräch. */
  start: string;
  placeholder: string;
  /** Vorschläge unter der letzten Antwort; ein Klick sendet sie. */
  chips: string[];
};

export const BOTS: Bot[] = [
  {
    id: "fall",
    name: "Fallbeispiel",
    note: "Situation aus dem Berufsalltag",
    start: "Beschreib kurz, was du brauchst: Thema, Fach, Stufe und Beruf. Du bekommst eine Situation aus dem Berufsalltag mit einem Auftrag für die Lernenden.",
    placeholder: "z. B. Prozentrechnen für den Detailhandel, 1. Lehrjahr",
    chips: ["Einfacher formulieren", "Anderes Berufsfeld", "Lösung zeigen"],
  },
];

export const botVon = (id: unknown): Bot | null => BOTS.find((b) => b.id === id) ?? null;

/** Zeichen pro Nachricht der Lehrperson. */
export const MAX_ZEICHEN = 4000;
/** So viele Nachrichten (beide Seiten, inkl. der neuen) und Zeichen gehen höchstens an die KI. */
export const VERLAUF_NACHRICHTEN = 12;
export const VERLAUF_ZEICHEN = 24000;
/** Nachrichten pro Gespräch (beide Seiten); danach beginnt ein neues. */
export const MAX_NACHRICHTEN = 40;
