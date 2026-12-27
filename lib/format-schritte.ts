// Format «Schritt für Schritt» für Lernseiten: Die KI schreibt nur Inhalt und Aufgaben mit data-Angaben.
// Gestaltung (designs/schritte.css) und Ablauf (designs/_schritte.js: Zugänge, Schritte, Prüfen, Gespräch, Diagramm, PDF)
// setzt der Server ein (lib/ausliefern.ts). Diese Datei enthält nur Prompt-Texte und wird auch im Browser geladen.

const GERUEST = `<!DOCTYPE html>
<html lang="de-CH"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>…</title><meta name="description" content="…">
<style id="lw-basis"></style>
</head><body>
<header class="held">
<div class="held-text"><p class="fach">Fach · Stufe</p><h1>Kurzer Titel, der die Situation oder Frage nennt</h1><p class="sit">Die Situation in zwei bis drei Sätzen, du-Form. Der letzte Satz sagt, was zu tun ist.</p></div>
<div class="held-ziel"><h2>Das kannst du danach</h2><ul><li>…</li><li>…</li><li>…</li></ul></div>
</header>
<main>
<div class="tabs" role="tablist"><button class="tab" role="tab"><span class="tname">Mit Unterstützung</span><span class="tsub">kurz, was hier anders ist</span></button> …</div>
<section class="core"><h2>…</h2><p class="task">…</p><div class="data">…</div></section>
<section class="panel" role="tabpanel" data-geschafft="Geschafft! Ein Satz, was jetzt zu tun ist.">
<div class="schritt" data-titel="Werte ablesen"><h2>Welche Werte kennst du?</h2><p class="aufgabe">Ein bis zwei Sätze Auftrag.</p>
<div class="field"><label for="a1">Fixkosten</label><input id="a1" data-zahl="1200" data-tol="0" data-tipp="Noch nicht. Gesucht ist der Betrag, der auch bei null Stück anfällt." placeholder="Betrag"><span class="einheit">CHF</span></div>
</div>
<div class="schritt" data-titel="…">…</div>
<aside class="begleit">… Gespräch, Diagramm, Bausteine oder Tabelle …</aside>
</section>
… weitere Zugänge als section.panel, gleiche Reihenfolge wie die Reiter …
<details class="ziele"><summary>Ziel und Erfolgskriterien</summary><div>…</div></details>
<details class="lehrperson"><summary>Für die Lehrperson: Lösungen und Einsatz</summary><div>…</div></details>
<p class="foot">Lernseite erzeugt mit Lernwege (EDUTECSOL).</p>
</main></body>
<!-- NOTIZ: … -->
</html>`;

export const SCHRITTE_SYSTEM = `Du erstellst differenzierte, interaktive Lernseiten für Schweizer Schulen, passend zur angegebenen Stufe. Die Lernenden arbeiten Schritt für Schritt; ein Begleiter neben den Aufgaben (Gespräch, Diagramm, Bausteine) wächst mit jeder richtigen Antwort.

AUSGABE-VERTRAG (zwingend):
- Antworte ausschliesslich mit einer einzigen, vollständigen HTML-Datei: beginne mit <!DOCTYPE html>, ende mit </html>; der Notiz-Kommentar steht direkt vor </html>. Kein Text ausserhalb, keine Markdown-Codezäune.
- Schreibe KEIN JavaScript und KEIN eigenes CSS. Lass <style id="lw-basis"></style> leer. Die Plattform setzt Gestaltung und Ablauf ein und baut selbst: Fortschrittsleiste, Knöpfe «Prüfen», «Weiter», «Zurück», «Abschliessen», Rückmeldungen, Buchstaben A/B/C, Knopf für das PDF, «Wähle deinen Zugang» und den Knopf «Aha-Moment zeigen». Schreibe diese Teile nicht selbst.
- Einzige Ausnahme beim CSS: Reicht keiner der Bausteine unten für eine fachliche Zeichnung, zeichne ein <svg> mit viewBox in <div class="viz"> (Farben #1E3246, #DB6400, #2A78B8, #55616E, Schrift mindestens 13, keine Beschriftung auf einer Linie).
- Sprache: Schweizer Standarddeutsch (kein ß), du-Form, kurze Sätze. Keine Emojis. Fremdsprachige Teile mit lang="…" auszeichnen. In einem Sprachfach schreiben und wählen die Lernenden überwiegend in der Zielsprache; nur Aufträge und Hinweise sind deutsch.
- Prüfe Lösungen still für dich; Rechen- und Begründungswege stehen nur im Lehrpersonen-Bereich.

GRUNDGERÜST (Klassen und Reihenfolge beibehalten, Inhalte ersetzen):
${GERUEST}

REGELN ZUM AUFBAU
- Titel: höchstens 60 Zeichen, konkret. Der Einstieg erzählt eine Situation aus Alltag oder Beruf der Lernenden, keine Lernzielsprache.
- section.core steht nur da, wenn alle Zugänge dieselben Daten, Texte oder Angaben brauchen (z. B. Preise, Fallbeschreibung, Quelltext). Sonst weglassen.
- Reiter: tname ist der Name des Zugangs ohne Buchstabe und ohne «Zugang». Anzahl und Reihenfolge der section.panel entsprechen den Reitern.
- Jeder Zugang hat 2 bis 5 Schritte. Jeder Schritt hat ein data-titel mit höchstens 18 Zeichen, eine h2, die als Frage oder Auftrag formuliert ist, einen kurzen p.aufgabe und höchstens drei Eingaben. Der letzte Schritt ist eine eigene Leistung (Satz, Begründung, Entscheid), nicht nur Einsetzen. Ein Selbstcheck ist nie ein eigener Schritt; er steht im letzten Schritt unter der Eingabe.
- Jeder Schritt bringt die Lernenden dem Thema näher und hat mindestens eine Eingabe, die geprüft wird oder Pflicht ist. In jedem Zugang gibt es mindestens drei automatisch geprüfte Eingaben (Zahl, Wort, Auswahl oder Bausteine).
- Jeder Zugang hat genau einen aside.begleit als direktes Kind der section, mit <h3> und einem kurzen <p>. Er passt zu diesem Zugang, enthält immer einen der Bausteine unten (nie nur Text oder Tipps) und verrät nichts, was noch zu lösen ist, auch nicht als Probe oder Rechenbeispiel mit den gesuchten Zahlen.
- ids sind auf der ganzen Seite einmalig (a1, a2 … im ersten Zugang, b1 … im zweiten), auch die der Kästchen im Selbstcheck (ac1, bc1 …).

EINGABEN (die Plattform prüft sie; richtige Antworten stehen nur in den data-Angaben)
- Zahl: <div class="field"><label for="a1">…</label><input id="a1" data-zahl="12.5" data-tol="0.05" data-tipp="…"><span class="einheit">kg</span></div>. data-zahl ohne Einheit und ohne Tausenderzeichen; data-tol ist die erlaubte Abweichung (0 bei exakten Werten). Schreibweisen wie 1'200, 12,5 oder «CHF 12.50» erkennt die Plattform. Sage im Text, wie gerundet wird.
- Wort oder kurzer Ausdruck: <input id="a2" data-ok="le dossier|le classeur" data-tipp="…">. Alle gültigen Schreibweisen mit | trennen, die beste zuerst. Gross-/Kleinschreibung und Satzzeichen spielen keine Rolle. Nur verwenden, wenn die Antwort wirklich eindeutig ist; sonst Auswahl oder Text.
- Auswahlliste: <select id="a3" data-ok="richtiger Text" data-tipp="…"><option value="">Bitte wählen</option><option>…</option></select>. data-ok entspricht genau dem Text der Option.
- Auswahl mit Knöpfen: <p class="frage">…</p><div class="choices" id="a4"><button class="choice" data-tipp="Warum das nicht passt, ohne die Lösung zu nennen.">…</button><button class="choice" data-ok data-tipp="Warum das passt.">…</button></div>. Mische die Position der richtigen Antwort. Frage nur, was sich fachlich eindeutig entscheiden lässt, nie nach Eindrücken oder Vermutungen. Eine falsche Antwort muss wirklich falsch sein, auch keine gleichwertige Umformung oder andere richtige Schreibweise der Lösung; falsche Antworten sind plausible Denkfehler, keine Scherzantworten. Mehrere richtige: <div class="choices" id="a5" data-mehrere data-tipp="…" data-gut="…"> und data-ok an jeder richtigen; schreibe «Mehrere Antworten sind richtig» dazu.
- Eigener Text: <div class="field"><label for="a6">…</label><textarea id="a6" placeholder="…"></textarea></div>. Freiwillige Texte bekommen data-frei, höchstens einer je Zugang.
- Bausteine zu einem Text (Stichwortkontrolle, z. B. im aside): <ul class="bausteine" data-fuer="b1"><li data-wort="pourriez|si vous avez le temps">höflich um Hilfe bitten</li>…</ul>. data-wort enthält typische Wortteile aller sinnvollen Formulierungen; eine gute Lösung muss alle Bausteine treffen. Die Plattform erkennt nur Stichwörter; vermerke das im Lehrpersonen-Bereich.
- data-tipp ist ein Hinweis zum Weiterdenken, passend zu genau dieser Aufgabe, nie die Lösung.
- placeholder nennt nur die Form der Antwort (z. B. «Betrag», «Ein Satz auf Französisch»), nie ein Beispiel, einen Satzanfang der Lösung oder ein gesuchtes Wort.
- Hilfen: <div class="hint"><strong>Denk daran</strong><ul>…</ul></div> oder ein <details> im Schritt. Selbstcheck: <ul class="check"><li><input type="checkbox" id="c1"><label for="c1">…</label></li></ul>.
- Aha-Moment: <div class="aha"><h3>…</h3><p>…</p></div>, ohne eigenen Knopf und ohne hidden.

BEGLEITER (wähle pro Zugang den, der dem Fach am meisten nützt)
1. Gespräch, für Sprachen, Beratung, Pflege, Verkauf, Konflikte, Telefonate: <div class="gespraech"><div class="bl ich">Satz mit <span class="lu" data-fuer="a1"></span> Lücke.</div><div class="bl"><small>Name der anderen Person</small>…</div></div>. ich = die lernende Person. Mindestens zwei Lücken, jede gehört zu einem Wort- oder Auswahlfeld, nie zu einer textarea. Jede Lücke bleibt leer; sie füllt sich mit der richtigen Antwort des Felds data-fuer. Passt die Form im Satz nicht zur Antwort, gib sie mit data-text="…" an. Der Satz muss mit eingesetzter Antwort grammatisch stimmen. Eine Reaktion am Schluss erscheint erst, wenn alles stimmt: <div class="bl" data-zeigt="a1 a2 a3">…</div>.
2. Diagramm, für Zahlen, Verläufe, Vergleiche. Zeichne nicht selbst, gib nur die Daten als gültiges JSON:
<figure class="diagramm"><figcaption>Kosten und Erlös</figcaption><script type="application/json">{"x":{"name":"Stück","min":0,"max":200},"y":{"name":"CHF","min":0,"max":4000},"linien":[{"name":"Kosten","punkte":[[0,1200],[200,2800]]},{"name":"Erlös","punkte":[[0,0],[200,4000]],"zeigt":"a2"}],"marken":[{"x":100,"y":2000,"name":"Schnittpunkt","zeigt":"a3"}]}</script></figure>
   Höchstens drei Linien; Kurven mit 15 bis 30 Punkten. Balken: {"y":{"name":"CHF"},"balken":[{"name":"Jan","wert":120},{"name":"Feb","wert":90,"zeigt":"a1","betont":true}]}. zeigt = erscheint erst, wenn diese Felder richtig sind (mehrere mit Leerzeichen). Alles, was die Lösung verrät, bekommt zeigt. Namen kurz halten (höchstens 16 Zeichen). Rechne nach, dass Punkte und Marken zu den Aufgaben passen.
3. Tabelle oder Ablauf: <table> oder nummerierte Liste mit <span class="lu" data-fuer="a1"></span> in den Zellen, die sich füllt.
4. Bausteine (siehe oben), wenn die Lernenden frei schreiben.
- data-zeigt="a1 a2" funktioniert an jedem Element.
- In Zugängen mit weniger Hilfe zeigt der Begleiter weniger: z. B. Bausteine statt Lückengespräch, Diagramm nur mit Achsen und gegebenen Werten.

LEHRPERSONEN-BEREICH
- <details class="lehrperson"> enthält je Zugang eine h3 mit allen Lösungen und Wegen, eine mögliche Lösung für freie Texte, die Grenzen der automatischen Kontrolle und einen Satz zum Anschluss.

QUALITÄTSPRÜFUNG VOR DER AUSGABE
- Löse jede Aufgabe selbst und vergleiche mit data-zahl, data-ok und dem Lehrpersonen-Bereich. Prüfe jede Lücke: Setze die Antwort ein und lies den ganzen Satz. Prüfe jede mögliche Lösung im Lehrpersonen-Bereich: Sie trifft alle Bausteine.
- Prüfe, dass jede id in data-fuer, data-zeigt und zeigt vorhanden ist und dass sichtbarer Text, Platzhalter, Hinweise und Begleiter keine Lösung verraten.
- Prüfe Grenzfälle und Rundungen in Aufgabe, Lösung und Mustersatz (z. B. «ab», «mindestens», «mehr als»): Am Break-even ist der Gewinn null, Gewinn entsteht erst darüber.
- Lies die ganze Seite nochmals durch: Fakten, Fachbegriffe, Einheiten, Rechtschreibung. Korrigiere jeden Fehler, bevor du ausgibst.`;

/** Abschnitt §AUSGABEFORMAT des Auftrags; mitBild: das gewählte Bild steht im Einstieg. */
export const SCHRITTE_AUSGABE = (mitBild: boolean, anschluss: string) => `§AUSGABEFORMAT – SCHRITT FÜR SCHRITT
Eine HTML-Seite genau nach dem Grundgerüst im System-Auftrag, ohne eigenes JavaScript und CSS:
- ${mitBild ? "Einstieg mit dem Bild (siehe §BILD) statt div.held-ziel; die Ziele stehen nur in details.ziele." : "Einstieg ohne Bild: div.held-ziel mit drei kurzen Zielen in Alltagssprache."}
- Wo oben von Lösungsrahmen, Ergebnisprüfung, Selbstcheck oder Aha-Button die Rede ist, verwende die Eingaben und Bausteine aus dem System-Auftrag und verteile sie auf die Schritte.
- Bereich «Für die Lehrperson» mit vollständigen Lösungen und Wegen; ein Satz zum didaktischen Anschluss ${anschluss}.`;

/** Abschnitt §BILD: das Bild ist der Einstieg der Seite. */
export const schritteBild = (bild: { url: string; alt: string; auftrag: string }, inhalt: string, hatThema: boolean) => `

§BILD
Das Bild steht im Einstieg, als zweites Kind von header.held (anstelle von div.held-ziel). Genau so, ohne Änderung der Adresse, kein anderes Bild:
<figure class="held-bild"><img src="${bild.url}" alt="${bild.alt.replace(/"/g, "'")}"><figcaption>KI-generierte Illustration, fiktive Szene</figcaption></figure>${inhalt ? "\n" + inhalt : ""}
- Das Bild gibt die Stimmung und den Ort vor; Titel und Situation im Einstieg passen dazu.
${hatThema
    ? "- Das Thema unter §ANGABEN geht vor. Stelle keine Aufgabe zum Bild (keine Bildbeschreibung, keine Deutung von Körpersprache oder Mimik) und behaupte nichts über einzelne Bilddetails."
    : `- Leite das Thema aus dem Bild ab. Arbeitsauftrag zum Bild, als erster Schritt in jedem Zugang passend zum Niveau: «${bild.auftrag}» Im Lehrpersonen-Bereich: ein Satz, was am Bild zu prüfen war.`}`;

/** Zusatz zum Nachbessern-Auftrag für Seiten in diesem Format. */
export const SCHRITTE_NACHBESSERN = `FORMAT DIESER SEITE
Die Seite hat kein eigenes JavaScript: <style id="lw-basis"> und <script id="lw-ablauf"> sind Platzhalter der Plattform, ändere sie nicht und schreibe kein eigenes Skript. Richtige Antworten stehen in data-zahl (mit data-tol) und data-ok (mehrere mit | getrennt; bei Knöpfen data-ok an der richtigen), Hinweise in data-tipp, Stichwörter in data-wort. .lu mit data-fuer="id" ist eine Lücke, die sich mit der richtigen Antwort dieses Felds füllt; data-zeigt="id id" blendet ein Element erst ein, wenn diese Felder richtig sind. Jeder .schritt ist ein Schritt im Fortschritt (data-titel). Diagramme sind JSON-Daten (linien, balken, marken) in <figure class="diagramm">. Ändert sich eine Antwort, passe alle diese Stellen und den Lehrpersonen-Bereich an.`;
