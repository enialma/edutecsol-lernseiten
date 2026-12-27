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
  /** Beispiele auf der Startseite des Assistenten; ein Klick füllt nur das Eingabefeld. */
  ideen: { name: string; text: string }[];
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
    ideen: [
      { name: "Prozentrechnen im Detailhandel", text: "Prozentrechnen im Detailhandel, 1. Lehrjahr, mit einer Rabattaktion" },
      { name: "Trinkmenge in der Pflege", text: "Trinkmenge kontrollieren in der Pflege, FaGe 2. Lehrjahr" },
      { name: "Reklamation im Verkauf", text: "Reklamation im Verkauf, Deutsch, 2. Lehrjahr" },
    ],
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
    ideen: [
      { name: "Mittelwert und Median", text: "Zwei Fragen zu Mittelwert und Median, Berufsmaturität" },
      { name: "Kaufvertrag", text: "Drei Fragen zum Kaufvertrag, 1. Lehrjahr KV" },
      { name: "Frage zum Begründen", text: "Eine Frage zum Begründen: Barzahlung oder Rechnung, 2. Lehrjahr" },
    ],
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
    ideen: [
      { name: "Auf B1 vereinfachen", text: "Vereinfache auf B1: " },
      { name: "Auf A2 vereinfachen", text: "Vereinfache auf A2: " },
      { name: "Fachwörter erklären", text: "Erkläre die Fachwörter in diesem Text: " },
    ],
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
    ideen: [
      { name: "45 Minuten Prozentrechnen", text: "45 Minuten zum Einstieg ins Prozentrechnen, 1. Lehrjahr" },
      { name: "90 Minuten mit Gruppenarbeit", text: "90 Minuten zum Thema Budget mit Gruppenarbeit, 1. Lehrjahr" },
      { name: "Repetition vor der Prüfung", text: "45 Minuten Repetition vor der Prüfung zum Kaufvertrag, 2. Lehrjahr" },
    ],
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
    ideen: [
      { name: "Einladung zum Elternabend", text: "Kurze Einladung zum Elternabend, freundlich" },
      { name: "Erinnerung an einen Termin", text: "Freundliche Erinnerung an einen Gesprächstermin" },
      { name: "Information zum Ausflug", text: "Information zu einem Klassenausflug mit Treffpunkt und Ausrüstung" },
    ],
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
