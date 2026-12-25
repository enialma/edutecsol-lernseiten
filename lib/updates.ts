// Versionsliste für die öffentliche Seite /updates: eine Version pro Kalenderwoche (Montag bis Sonntag),
// neueste zuerst, v0.x bis die Plattform fertig ist. Jede neue Funktion («neu»), Verbesserung («besser»)
// und Fehlerbehebung («fix») kommt hinein; was nur Admins betrifft, hat admin: true und ist nur für Admins sichtbar.
// Neue Einträge nur nach Rücksprache ergänzen.

export type UpdateArt = "neu" | "besser" | "fix";
export type UpdatePunkt = { art: UpdateArt; text: string; admin?: boolean };
export type Update = { version: string; von: string; bis: string; titel: string; punkte: UpdatePunkt[] };

export const UPDATES: Update[] = [
  {
    version: "0.11", von: "21.12.2026", bis: "27.12.2026", titel: "Assistent",
    punkte: [
      { art: "neu", text: "Assistent für Lehrpersonen: Fallbeispiel, Prüfungsfragen, Text vereinfachen, Lektionsplanung und Elternbrief im Gespräch erarbeiten, kopieren oder als Word speichern." },
      { art: "neu", text: "«Daraus eine Lernseite machen» leitet aus dem Gespräch einen Entwurf ab und füllt «Neue Seite» damit aus." },
      { art: "neu", text: "200 Nachrichten pro Monat, getrennt vom Kontingent für Lernseiten." },
      { art: "besser", text: "Lernseiten mit Claude entstehen mit einem neueren Modell und sind deutlich schneller fertig." },
      { art: "besser", text: "Neue Abos enthalten pro Monat 5 Lernseiten mit Claude und bis zu 500 Nachrichten mit dem Lerncoach. Bestehende Abos behalten ihre bisherigen Mengen." },
    ],
  },
  {
    version: "0.10", von: "30.11.2026", bis: "6.12.2026", titel: "Bilder als Material",
    punkte: [
      { art: "besser", text: "Beim Erzeugen lässt sich ein eigenes Bild als Material wählen, neu auch als Beschriftungsaufgabe." },
    ],
  },
  {
    version: "0.9", von: "23.11.2026", bis: "29.11.2026", titel: "Erzeugen im Hintergrund",
    punkte: [
      { art: "neu", text: "Erzeugen und Nachbessern laufen im Hintergrund weiter, auch wenn das Fenster geschlossen wird. In der Sammlung zeigt ein Ladekreis den Stand, bei Fehlern gibt es «Erneut versuchen»." },
      { art: "neu", text: "Laufende Erzeugungen und Nachbesserungen lassen sich abbrechen. Eine abgebrochene Erzeugung zählt ab 2 Minuten 0.5 und ab 3 Minuten 1 im Kontingent." },
      { art: "neu", text: "Bilder entstehen und werden nachgebessert im Hintergrund, mit Ladekreis, Abbrechen ohne Kosten und «Erneut versuchen»." },
      { art: "neu", text: "Nachbessern von Bildern als neue Fassung (gleicher Bildlink, bis zu 7) oder als eigenes Bild; alle Fassungen lassen sich ansehen und wieder verwenden." },
      { art: "besser", text: "«Bild erzeugen» ist kürzer: zuerst die Bildart wählen (z. B. Comic, Karikatur, mathematische Zeichnung), dann nur noch Thema und was zu sehen sein soll." },
    ],
  },
  {
    version: "0.8", von: "16.11.2026", bis: "22.11.2026", titel: "Nachbessern und Designs",
    punkte: [
      { art: "neu", text: "Lernseiten nachbessern: Du beschreibst in eigenen Worten, was geändert werden soll, die KI ändert nur diese Stellen. Der Freigabelink bleibt gleich." },
      { art: "neu", text: "Alle Fassungen einer Lernseite werden aufbewahrt. Du kannst jede ältere oder neuere Fassung ansehen und wieder verwenden, im kleinen Fenster neben «Nachbessern»." },
      { art: "neu", text: "Pro Lernseite sind fünf Nachbesserungen möglich, die Karte zeigt «noch X von 5»." },
      { art: "neu", text: "Eine Nachbesserung zählt 0.2 einer Lernseite im Kontingent der verwendeten KI. Das Kontingent wird nie überschritten." },
      { art: "neu", text: "Designs für Lernseiten: Klassisch, Frisch und Dunkel. Wählbar beim Erzeugen und nachträglich auf der Detailseite, Inhalt und Freigabelink bleiben gleich." },
      { art: "neu", text: "Schalter «Lösungen für Lernende» beim Freigabelink: Der Bereich für die Lehrperson wird erst nach Freigabe sichtbar, über denselben Link." },
      { art: "neu", text: "Automatische Abmeldung nach längerer Inaktivität, mit Warnhinweis kurz vorher." },
      { art: "besser", text: "Detailseite: Die Vorschau läuft beim Scrollen mit, die Einstellungskarten sind blassblau hinterlegt." },
      { art: "besser", text: "Erzeugen: Die Datei wird über den Knopf «Datei auswählen» gewählt und lässt sich mit × wieder entfernen." },
      { art: "besser", text: "Das Kontingent zeigt, an welchem Datum es zurückgesetzt wird." },
      { art: "fix", text: "Zu grosse Dateien (über 4 MB) werden schon beim Auswählen abgewiesen, nicht erst nach dem Absenden." },
      { art: "neu", text: "Admins können ohne Grenze nachbessern.", admin: true },
      { art: "besser", text: "Benutzerübersicht: Die Spalte «Monat» zeigt den Verbrauch im Kontingent inklusive Nachbesserungen.", admin: true },
    ],
  },
  {
    version: "0.7", von: "9.11.2026", bis: "15.11.2026", titel: "Neue Oberfläche und KI nur aus der Schweiz",
    punkte: [
      { art: "neu", text: "Neue Oberfläche im geschützten Bereich: Seitenleiste mit Navigation, Kontingent und Konto, auf dem Handy oben." },
      { art: "neu", text: "Mein Bereich neu: Karten für die Seitentypen, zuletzt erzeugte Seiten und Klassenlinks." },
      { art: "neu", text: "Neue Seite erzeugen als Assistent in vier Schritten: Material, Was entsteht, Einstellungen, Erzeugen. Rechts steht laufend die Zusammenfassung." },
      { art: "neu", text: "Seitentyp Arbeitsblatt: dieselben didaktischen Einstellungen wie die Lernseite, aber für Papier." },
      { art: "neu", text: "Mehr Einstellungen beim Erzeugen: Differenzierung nach Niveau, Lerntyp oder Berufsfeld (auch eigene Berufsfelder), mehrere Zugänge und Sozialformen, zweisprachige Seiten." },
      { art: "neu", text: "Der generierte Prompt lässt sich beim Erzeugen anzeigen." },
      { art: "neu", text: "Schulmodus «KI nur Schweiz»: Konten einer Schule nutzen dann nur Infomaniak, für Lernseiten, Bilder und den Lerncoach." },
      { art: "besser", text: "Sammlung als Tabelle mit Reitern (Meine Seiten, Meine Schule, Pool), Suche und Filter nach Seitentyp." },
      { art: "besser", text: "Detailseite neu: Vorschau links, Freigabe mit QR-Code, Lerncoach und Exporte rechts." },
      { art: "besser", text: "Lerncoach für Lernende: auf dem Handy als Leiste unten, auf breiten Bildschirmen schwebend rechts unten." },
      { art: "besser", text: "Klassen und Gruppen, Bilder und die Werkzeuge (Prompt-Generator, Bildprompt-Generator) im neuen Stil." },
      { art: "besser", text: "Startseite: gleiches Menü auf allen Seiten, häufige Fragen für Schulen, Rückmeldung aus dem Unterricht, Vorschaubild beim Teilen des Links." },
      { art: "besser", text: "Die Datenschutzseite beschreibt den Schulmodus «KI nur Schweiz»." },
      { art: "fix", text: "Bildprompt-Generator: Die Etiketten im Stolperstein-Check waren unsichtbar." },
      { art: "fix", text: "Kopfzeile: Die Menülinks brechen nicht mehr um, der Knopf «Anmelden» hat wieder weisse Schrift." },
      { art: "neu", text: "Schulmodus «KI nur Schweiz» pro Institution ein- und ausschalten (Benutzer > Institutionen).", admin: true },
      { art: "besser", text: "Benutzerverwaltung mit Reitern Zugänge, Institutionen und Nutzung.", admin: true },
    ],
  },
  {
    version: "0.6", von: "2.11.2026", bis: "8.11.2026", titel: "Hellere Flächen und Prompt-Generator",
    punkte: [
      { art: "besser", text: "Hintergründe hellgrau statt Creme: auf der Website, in den erzeugten Lernseiten, den Beispielseiten und im Word-Export." },
      { art: "besser", text: "Startseite weiss mit hellgrauen Abschnitten, die Namen der Generatoren sind verlinkt." },
      { art: "besser", text: "Prompt-Generator: Sozialform wählbar und mehrere Zugänge auf einmal." },
      { art: "fix", text: "Prompt-Generator: Wenn eine KI die Designbasis ungenau abschrieb, war die Seite ohne Farben. Das ist jetzt abgesichert." },
    ],
  },
  {
    version: "0.5", von: "26.10.2026", bis: "1.11.2026", titel: "Neue Seitentypen und KI-Lerncoach",
    punkte: [
      { art: "neu", text: "Seitentyp Prüfungsvorbereitung: Lernziele checken, Übungsprüfung mit Timer und Note, Lücken schliessen, Lernplan." },
      { art: "neu", text: "Seitentyp Lernspiel: vier Levels (Erkennen, Erinnern, Anwenden, Meistern) mit Punkten, Serie, Leben und Bestleistung." },
      { art: "neu", text: "Seitentyp Lernhilfe: Merkblatt (A4), Lernkarten zum Umdrehen und Glossar mit Suche." },
      { art: "neu", text: "KI-Lerncoach für Lernende über den Freigabelink: gestufte Hilfe statt fertiger Lösungen, ohne Login und ohne Speicherung. Pro Seite ein- und ausschaltbar, Stil und KI wählbar." },
      { art: "neu", text: "Lerncoach: anonyme Auswertung, zu welchen Teilen und Zugängen Fragen gestellt wurden." },
      { art: "neu", text: "Lerncoach auch in der Vorschau der Lehrperson ausprobieren." },
      { art: "neu", text: "Abo-Variante «mit Lerncoach»." },
      { art: "neu", text: "Klassen und Gruppen: Seiten ordnen, eine Seite mehreren Gruppen zuordnen, Klassenlink mit QR-Code für alle freigegebenen Seiten einer Gruppe." },
      { art: "neu", text: "ChatGPT als dritte KI für Lernseiten." },
      { art: "neu", text: "Einheitliches Design für alle erzeugten Lernseiten: Farben und Schriften wie die Plattform, offline ohne Webfonts." },
      { art: "neu", text: "Neues Erscheinungsbild für Startseite, Beispiele und Werkzeuge. Auf der Startseite lässt sich je ein Beispiel pro Seitentyp direkt ausprobieren." },
      { art: "besser", text: "Infomaniak nutzt ein neues, leistungsfähigeres Modell (Qwen 3.5)." },
      { art: "besser", text: "Erzeugen: mehr Zeit für grosse Seiten (bis knapp 10 Minuten), Geschwindigkeit im Fortschritt und eine klare Meldung, falls es doch zu lange dauert." },
      { art: "besser", text: "Die Server laufen in Frankfurt statt in den USA, wie auf der Datenschutzseite beschrieben." },
      { art: "besser", text: "Prompt-Generator: Designbasis im Prompt, in der Vorschau eingeklappt, gleiche Breite wie die anderen Werkzeuge." },
      { art: "besser", text: "Startseite überarbeitet: vier Seitentypen, Lerncoach, Preise mit Einführungspreisen bis 31. Januar 2027." },
      { art: "besser", text: "Klarstellung: Ein Abo gilt für eine Lehrperson, Lernende brauchen weder Konto noch Abo." },
      { art: "fix", text: "Sammlung: Mit ChatGPT erzeugte Seiten wurden als Infomaniak angezeigt." },
      { art: "fix", text: "Prompt-Generator: Die Designbasis im Prompt färbte die Seite des Generators selbst ein." },
      { art: "fix", text: "Die Schalter für Lerncoach und Sichtbarkeit werden zuverlässig gespeichert." },
      { art: "fix", text: "Das Fenster des Lerncoachs schliesst sich beim Wechsel in die Übungsprüfung." },
      { art: "neu", text: "Lerncoach als Zusatzoption pro Lehrperson freischalten.", admin: true },
      { art: "neu", text: "Modell beim Erzeugen übersteuern (für Modelltests).", admin: true },
      { art: "neu", text: "Testplattform mit eigener Datenbank, Hinweis «Testplattform» in der Kopfzeile.", admin: true },
      { art: "besser", text: "Infomaniak: Bei einem ungültigen Modellnamen zeigt die Meldung alle gültigen Modelle.", admin: true },
    ],
  },
  {
    version: "0.4", von: "12.10.2026", bis: "18.10.2026", titel: "Bildprompt-Generator",
    punkte: [
      { art: "besser", text: "Bildprompt-Generator: Unterrichtsthema, Lernziel und Motiv als mehrzeilige Felder, öffentlich und im geschützten Bereich." },
    ],
  },
  {
    version: "0.3", von: "5.10.2026", bis: "11.10.2026", titel: "Bilder für Lernaufgaben",
    punkte: [
      { art: "neu", text: "Bildprompt-Generator: aus Lernziel und Motiv einen Bildprompt, Arbeitsauftrag, Stolperstein-Check und Kennzeichnung erstellen." },
      { art: "neu", text: "Bilder direkt in Lernwege erzeugen, mit Varianten zum Nachbessern, Bildlink und Monatskontingent." },
      { art: "neu", text: "Bilder in Lernseiten einbinden (auch im Word-Export), mit der Schule oder im Pool teilen und kopieren." },
      { art: "neu", text: "Beispiele für Bilder in Lernaufgaben, unter anderem Backstube, Pflege, Französisch, Deutsch und ABU." },
      { art: "neu", text: "Übersicht aller 14 Lernseiten-Beispiele nach Fachbereich." },
      { art: "besser", text: "Bildprompt-Generator: Eingaben werden gemerkt, Teilen-Link, Beispielbild je Schnellstart, Druckblatt A4 und passende Aufträge zum Nachbessern." },
      { art: "besser", text: "Startseite entschlackt, mit Sprungleiste zu den Abschnitten und «Nach oben»." },
      { art: "fix", text: "Bild erzeugen: Die Eingabefelder verloren beim Tippen den Fokus." },
    ],
  },
  {
    version: "0.2", von: "28.9.2026", bis: "4.10.2026", titel: "Geschützter Bereich: Lernseiten direkt erzeugen",
    punkte: [
      { art: "neu", text: "Anmeldung mit Microsoft 365 oder Passwort." },
      { art: "neu", text: "Lernseiten direkt in Lernwege erzeugen: didaktische Einstellungen, Material als PDF, Word, PowerPoint oder Text, KI wählbar." },
      { art: "neu", text: "Sammlung mit Vorschau, Download, Umbenennen und Löschen, Filter nach Fach, Stufe und Suche." },
      { art: "neu", text: "Freigabelink mit QR-Code: Lernende öffnen die Seite ohne Login, die Freigabe lässt sich jederzeit zurückziehen." },
      { art: "neu", text: "Pool: Seiten mit allen Lehrpersonen teilen und in die eigene Sammlung kopieren. Sichtbarkeit auch «nur meine Schule»." },
      { art: "neu", text: "Druckvorlage A4 hoch: ohne Knöpfe, jeder Zugang auf einer neuen Seite, in EDUTECSOL-Farben." },
      { art: "neu", text: "Word-Export als Arbeitsblatt mit Schreiblinien und Kästchen." },
      { art: "neu", text: "Moodle: als SCORM-Paket oder direkt als Link-Aktivität in einen Kurs." },
      { art: "neu", text: "Monatskontingent pro Person." },
      { art: "neu", text: "Zugang als Abo für Einzelpersonen, bezahlbar mit TWINT, PostFinance oder Karte, Kündigung im geschützten Bereich." },
      { art: "neu", text: "Seiten zu Datenschutz und AGB." },
      { art: "besser", text: "Startseite neu, für Schulen allgemein statt nur für die Berufsbildung." },
      { art: "besser", text: "Die KI-Anweisung richtet sich an Schweizer Schulen allgemein." },
      { art: "besser", text: "Word-Export: Beschriftung und Schreiblinie stehen auf einer Zeile." },
      { art: "besser", text: "Login: Bei einem Fehler wird der Fehlercode angezeigt und erklärt." },
      { art: "fix", text: "Word-Export: Seiten ohne vollständigen Seitenaufbau ergaben einen einzigen Textblock." },
      { art: "neu", text: "Benutzerverwaltung: Konten anlegen, sperren und Passwörter setzen.", admin: true },
      { art: "neu", text: "Nutzungsübersicht pro Person.", admin: true },
      { art: "neu", text: "Institutionen verwalten.", admin: true },
      { art: "neu", text: "Beispielseiten als Pool-Seiten übernehmen.", admin: true },
      { art: "fix", text: "Pool, Freigabe und Löschen funktionieren bei Seiten anderer Personen.", admin: true },
    ],
  },
  {
    version: "0.1", von: "7.9.2026", bis: "20.9.2026", titel: "Die ersten Seiten",
    punkte: [
      { art: "neu", text: "Startseite mit Beispiel-Lernseiten, unter anderem Abschreibung, Pharma-Rechnen, IT-Security, Prozentrechnen, Statistik, Geschichte der KI, Französisch und Pflegedokumentation." },
      { art: "neu", text: "Prompt-Generator: den Auftrag für eine differenzierte Lernseite zusammenstellen und in eine KI nach Wahl kopieren." },
      { art: "neu", text: "Master-Prompt als Textvorlage." },
      { art: "besser", text: "Prompt-Generator mehrfach überarbeitet." },
    ],
  },
];

/** Einträge für die Anzeige: Admin-Punkte nur für Admins; Versionen ohne sichtbare Punkte fallen weg. */
export function updatesFuer(isAdmin: boolean): Update[] {
  return UPDATES.map((u) => ({ ...u, punkte: u.punkte.filter((p) => isAdmin || !p.admin) })).filter((u) => u.punkte.length > 0);
}
