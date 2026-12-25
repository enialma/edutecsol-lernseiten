// Die Assistenten im Bereich «Assistent»: Namen, Vorschläge und Grenzen (ohne Datenbank und ohne Regeln für die KI,
// darum auch im Browser nutzbar). Die Regeln stehen serverseitig in lib/assistent.ts.

export type BotId = "fall" | "pruef" | "text" | "plan" | "brief";

export type Bot = {
  id: BotId;
  name: string;
  /** Kurzbeschreibung auf der Kachel. */
  note: string;
  /** Einleitung im leeren Gespräch. */
  start: string;
  /** Beispiel im leeren Eingabefeld: erste Nachricht und weitere Nachrichten. */
  placeholder: string;
  weiter: string;
  /** Vorschläge unter der letzten Antwort; ein Klick sendet sie. */
  chips: string[];
  /** Lässt sich aus dem Gespräch der Entwurf einer Lernseite ableiten? */
  lernseite: boolean;
};

export const BOTS: Bot[] = [
  {
    id: "fall",
    name: "Fallbeispiel",
    note: "Situation aus dem Berufsalltag",
    start: "Beschreib kurz, was du brauchst: Thema, Fach, Stufe und Beruf. Du bekommst eine Situation aus dem Berufsalltag mit einem Auftrag für die Lernenden.",
    placeholder: "z. B. Prozentrechnen für den Detailhandel, 1. Lehrjahr",
    weiter: "z. B. Mit einem Beispiel aus der Pflege",
    chips: ["Einfacher formulieren", "Anderes Berufsfeld", "Lösung zeigen"],
    lernseite: true,
  },
  {
    id: "pruef",
    name: "Prüfungsfragen",
    note: "Fragen mit Lösung und Punkten",
    start: "Nenn Thema, Fach, Stufe und wie viele Fragen du brauchst. Du bekommst Fragen mit Punkten und Lösungen. Du kannst auch deinen Unterrichtstext einfügen.",
    placeholder: "z. B. Zwei Fragen zu Mittelwert und Median, Berufsmaturität",
    weiter: "z. B. Eine Frage zum Begründen dazu",
    chips: ["Schwieriger", "Zwei weitere Fragen", "Punkte anpassen"],
    lernseite: true,
  },
  {
    id: "text",
    name: "Text vereinfachen",
    note: "Fachtext in klarer Sprache",
    start: "Füge deinen Text ein und nenn das Sprachniveau, zum Beispiel A2 oder B1. Ohne Angabe schreibe ich auf B1. Wichtige Fachwörter bleiben und werden erklärt.",
    placeholder: "z. B. Vereinfache auf B1: …",
    weiter: "z. B. Bitte auf A2",
    chips: ["Noch kürzer", "Fachwörter erklären", "Fragen zum Text"],
    lernseite: true,
  },
  {
    id: "plan",
    name: "Lektionsplanung",
    note: "Ablauf mit Zeiten und Sozialform",
    start: "Nenn Thema, Stufe und Dauer. Du bekommst einen Ablauf mit Zeiten und Sozialformen.",
    placeholder: "z. B. 45 Minuten zum Einstieg ins Prozentrechnen, 1. Lehrjahr",
    weiter: "z. B. Mit einer Übung am Computer",
    chips: ["Mehr Partnerarbeit", "Auf 45 Minuten kürzen", "Hausaufgabe ergänzen"],
    lernseite: true,
  },
  {
    id: "brief",
    name: "Elternbrief",
    note: "Informieren, einladen, erinnern",
    start: "Sag kurz, worum es geht. Für Namen, Datum und Ort setze ich Platzhalter wie [NAME] und [DATUM]. Die füllst du erst nach dem Kopieren aus.",
    placeholder: "z. B. Kurze Einladung zum Elternabend, freundlich",
    weiter: "z. B. Mit einem Hinweis zur Anmeldung",
    chips: ["Kürzer", "In einfacher Sprache", "Auf Englisch"],
    lernseite: false,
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
