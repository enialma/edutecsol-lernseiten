import Link from "next/link";
import Topbar from "../Topbar";
import Footer from "../Footer";

export const metadata = { title: "Datenschutz – Lernwege EDUTECSOL" };

const STAND = "25. Dezember 2026";

export default function DatenschutzPage() {
  return (
    <>
      <Topbar />
      <main>
        <div className="wrap legal" style={{ maxWidth: 820 }}>
          <p className="kicker">Rechtliches</p>
          <h1>Datenschutz</h1>
          <p className="lead">
            Was lernwege.edutecsol.ch speichert, wohin Daten fliessen und was Lehrpersonen beim Einsatz beachten sollten.
            Stand: {STAND}.
          </p>

          <div className="card" style={{ marginBottom: "1rem" }}>
            <h2 style={{ marginTop: 0 }}>Das Wichtigste in Kürze</h2>
            <ul>
              <li><b>Keine Daten von Lernenden.</b> Lernende öffnen Lernseiten ohne Konto. Ihre Eingaben bleiben im Browser und werden nirgends gespeichert.</li>
              <li><b>Hochgeladenes Material wird nicht aufbewahrt.</b> Aus PDF, Word oder PowerPoint wird nur der Text ausgelesen und an die gewählte KI geschickt. Die Datei selbst wird nie gespeichert, der ausgelesene Text nur, bis die Seite fertig ist (bei einem Fehler höchstens sieben Tage für «Erneut versuchen»).</li>
              <li><b>Drei KI-Anbieter zur Wahl.</b> Claude (Anthropic, Verarbeitung in den USA), ChatGPT (OpenAI, Verarbeitung in den USA) oder ein bei Infomaniak gehostetes Open-Source-Modell (Verarbeitung in der Schweiz). Die Lehrperson entscheidet pro Lernseite.</li>
              <li><b>Schulmodus «KI nur Schweiz».</b> Auf Wunsch einer Schule nutzen alle ihre Konten nur Infomaniak (Schweiz): für Lernseiten, Bilder, den Lerncoach und den Assistenten. Die Anbieter in den USA sind dann gesperrt.</li>
              <li><b>Konten nur für Lehrpersonen.</b> Gespeichert werden E-Mail, Name, Schule und Anmeldezeitpunkte. Kein Tracking, keine Werbung, keine Analyse-Cookies.</li>
              <li><b>KI-Lerncoach ohne Speicherung.</b> Schaltet die Lehrperson den Coach auf einer Lernseite ein, können Lernende ihm Fragen stellen. Die Nachrichten gehen an den gewählten KI-Anbieter (Standard: Infomaniak, Schweiz) und werden von uns nicht gespeichert. Gezählt werden nur Anzahl und Umfang der Nachrichten je Seite und Tag. Lernende sollen keine Namen oder persönlichen Angaben eingeben; der Coach fragt nicht danach.</li>
              <li><b>Assistent für Lehrpersonen.</b> Die Nachrichten gehen nur an Infomaniak (Verarbeitung in der Schweiz). Gespräche werden in unserer Datenbank in Frankfurt (EU) gespeichert und sind bis 30 Tage nach der letzten Nachricht abrufbar. Die Lehrperson kann sie jederzeit selbst löschen. Lernende haben keinen Zugang.</li>
            </ul>
          </div>

          <h2>1. Verantwortliche Stelle</h2>
          <p>
            EDUTECSOL GmbH · Alte Landstrasse 152b · 6314 Unterägeri · Schweiz<br /><a href="mailto:info@edutecsol.ch">info@edutecsol.ch</a><br />
            Es gilt das Schweizer Datenschutzgesetz (DSG). Für Nutzerinnen und Nutzer aus der EU gelten zusätzlich die Grundsätze der DSGVO.
          </p>

          <h2>2. Welche Daten wir speichern</h2>
          <table>
            <thead><tr><th>Daten</th><th>Zweck</th><th>Dauer</th></tr></thead>
            <tbody>
              <tr>
                <td><b>Konto der Lehrperson</b><br /><span className="small-note">E-Mail, Name, Schule/Organisation, Rolle, Gültigkeit, Zeitpunkt und Art des letzten Logins, bei Passwort-Login ein gehashtes Passwort (bcrypt)</span></td>
                <td>Zugangskontrolle, Zuordnung der erzeugten Lernseiten, Abrechnung des Zugangs</td>
                <td>Bis zur Löschung des Kontos</td>
              </tr>
              <tr>
                <td><b>Erzeugte Lernseiten</b><br /><span className="small-note">HTML-Datei, gewählte didaktische Einstellungen, Fach, Stufe, Thema, Name der hochgeladenen Datei, verwendeter KI-Anbieter, Tokenzahl, Dauer</span></td>
                <td>Sammlung der Lehrperson, Download, Freigabe, Kostenkontrolle</td>
                <td>Bis die Lehrperson sie löscht</td>
              </tr>
              <tr>
                <td><b>Erzeugte Bilder</b><br /><span className="small-note">Bilddatei samt früheren Fassungen (Nachbessern), Bilder-Rezept, Prompt, Änderungsaufträge, verwendeter Bilddienst, Tokenzahl, Dauer</span></td>
                <td>Bilder der Lehrperson, Bildlink, Einbinden in Lernseiten, Kostenkontrolle</td>
                <td>Bis die Lehrperson das Bild löscht</td>
              </tr>
              <tr>
                <td><b>Aufträge im Hintergrund</b><br /><span className="small-note">Beim Erzeugen: Einstellungen, ausgelesener Text des Materials, Name der Datei, KI-Anbieter, Stand und allfällige Fehlermeldung. Beim Nachbessern: Text des Auftrags und Stand. Bei Bildern: das Bilder-Rezept bzw. der Änderungsauftrag</span></td>
                <td>Erzeugen und Nachbessern laufen weiter, wenn das Fenster geschlossen wird; «Erneut versuchen» nach einem Fehler</td>
                <td>Materialtext bis die Seite fertig ist; fehlgeschlagene Aufträge höchstens 7 Tage, beendete 1 Tag</td>
              </tr>
              <tr>
                <td><b>Erzeugungsprotokoll</b><br /><span className="small-note">Pro KI-Erzeugung: Zeitpunkt, KI-Anbieter, Modell, Tokenzahl. Kein Inhalt, kein Material</span></td>
                <td>Monatskontingent pro Person, Kostenkontrolle, Abrechnung</td>
                <td>Bis zur Löschung des Kontos, auch wenn die Lernseite gelöscht wird</td>
              </tr>
              <tr>
                <td><b>Gespräche mit dem Assistenten</b><br /><span className="small-note">Nachrichten, Antworten, Titel, Zeitpunkte, allfälliger Entwurf einer Lernseite</span></td>
                <td>Gespräch fortsetzen, als Word speichern, Lernseite vorbereiten</td>
                <td>Bis die Lehrperson sie löscht, sonst 30 Tage nach der letzten Nachricht</td>
              </tr>
              <tr>
                <td><b>Zähler des Assistenten</b><br /><span className="small-note">Anzahl Nachrichten und Tokenzahl pro Monat, kein Inhalt</span></td>
                <td>Monatslimit, Kostenkontrolle</td>
                <td>Bis zur Löschung des Kontos</td>
              </tr>
              <tr>
                <td><b>Moodle-Verbindung</b> (freiwillig)<br /><span className="small-note">Adresse des Moodle und persönlicher Webservice-Token der Lehrperson, der Token verschlüsselt (AES-256)</span></td>
                <td>Lernseite auf Knopfdruck als Link in einen eigenen Moodle-Kurs legen</td>
                <td>Bis die Lehrperson die Verbindung trennt oder das Konto gelöscht wird</td>
              </tr>
              <tr>
                <td><b>Sitzungs-Cookie</b><br /><span className="small-note">Verschlüsseltes Login-Token, dazu ein CSRF-Schutz-Cookie</span></td>
                <td>Angemeldet bleiben, Schutz vor fremden Formularaufrufen</td>
                <td>14 Tage oder bis zur Abmeldung</td>
              </tr>
              <tr>
                <td><b>Server-Protokolle</b><br /><span className="small-note">IP-Adresse, Zeitpunkt, aufgerufene Adresse, Fehlermeldungen</span></td>
                <td>Betrieb, Fehlersuche, Abwehr von Missbrauch</td>
                <td>Kurzfristig beim Hosting-Anbieter</td>
              </tr>
            </tbody>
          </table>

          <h2>3. Was wir nicht speichern</h2>
          <ul>
            <li>Hochgeladene Dateien. Sie werden im Arbeitsspeicher zu Text verarbeitet und nicht gespeichert. Der ausgelesene Text bleibt nur beim laufenden Auftrag (siehe oben), der Dateiname als Hinweis in der Sammlung.</li>
            <li>Eingaben von Lernenden auf einer Lernseite. Lösungen, Selbstchecks und Texte verlassen den Browser der Lernenden nicht.</li>
            <li>Nutzungsstatistiken, Werbe- oder Analyse-Cookies. Es gibt keinen Google-Analytics-Einsatz und keine Social-Media-Plugins.</li>
          </ul>

          <h2>4. Beteiligte Dienstleister</h2>
          <table>
            <thead><tr><th>Dienst</th><th>Wofür</th><th>Standort / Hinweis</th></tr></thead>
            <tbody>
              <tr><td><b>Vercel Inc.</b></td><td>Hosting der Plattform, Ausführung der Server-Funktionen</td><td>Server-Funktionen in Frankfurt (EU); Vercel ist US-Unternehmen mit Standardvertragsklauseln</td></tr>
              <tr><td><b>Neon Inc.</b></td><td>Datenbank (Konten, Lernseiten, Bilder, Gespräche mit dem Assistenten)</td><td>Datenbank-Region Frankfurt (EU)</td></tr>
              <tr><td><b>Microsoft Entra ID</b></td><td>Anmeldung mit Microsoft-365-Schulkonto</td><td>Wir erhalten nur E-Mail und Anzeigename. Kein Zugriff auf Mails, Dateien oder Kalender</td></tr>
              <tr><td><b>Anthropic PBC</b> (Claude)</td><td>KI-Erzeugung der Lernseite und Antworten des Lerncoachs, wenn «Claude» gewählt ist (nicht im Schulmodus «KI nur Schweiz»)</td><td>Verarbeitung in den USA. Über die kommerzielle Schnittstelle; Eingaben werden gemäss Anthropic nicht zum Training der Modelle verwendet. Eingaben und Ergebnisse werden dort in der Regel innerhalb von 30 Tagen gelöscht. Länger aufbewahrt werden sie bei Verdacht auf einen Verstoss gegen die Nutzungsregeln von Anthropic (bis zu 2 Jahre) oder wenn das Gesetz es verlangt</td></tr>
              <tr><td><b>Payrexx AG</b></td><td>Bezahlung des Abos für Einzelpersonen</td><td>Schweizer Unternehmen (Thun). Payrexx erhält E-Mail und Zahlungsdaten. Wir sehen und speichern keine Karten- oder TWINT-Daten, nur eine Abo-Nummer</td></tr>
              <tr><td><b>OpenAI, L.L.C.</b> (ChatGPT, gpt-image)</td><td>KI-Erzeugung der Lernseite, wenn «ChatGPT» gewählt ist; KI-Erzeugung und Nachbessern von Bildern für Lernaufgaben («Bild direkt erzeugen»); nicht im Schulmodus «KI nur Schweiz»</td><td>Verarbeitung in den USA. Über die kommerzielle Schnittstelle; für das Erzeugen von Bildern werden nur der Bildprompt und beim Nachbessern das Ausgangsbild übermittelt. Eingaben werden gemäss OpenAI nicht zum Training der Modelle verwendet</td></tr>
              <tr><td><b>Infomaniak Network SA</b> (AI Tools)</td><td>KI-Erzeugung der Lernseite, wenn «Infomaniak» gewählt ist; Antworten des Lerncoachs (Standard); Antworten des Assistenten (immer Infomaniak); Bilder mit Flux, wenn gewählt; im Schulmodus «KI nur Schweiz» der einzige KI-Anbieter</td><td>Verarbeitung in der Schweiz, Schweizer Unternehmen, Open-Source-Modell auf Infomaniak-Servern; Eingaben werden gemäss Infomaniak nicht zum Training verwendet</td></tr>
            </tbody>
          </table>
          <p>
            An die KI-Anbieter gehen nur die Inhalte, die es für die Aufgabe braucht: Text des Materials, ein gewähltes Bild und die Einstellungen,
            beim Assistenten die Nachrichten des Gesprächs. Keine Kontodaten, keine E-Mail-Adresse. Wird aus einem Gespräch eine Lernseite erzeugt,
            geht der Entwurf an die KI, die dafür gewählt ist.
          </p>
          <div className="card" style={{ marginBottom: "1rem" }}>
            <h3 style={{ marginTop: 0 }}>Schulmodus «KI nur Schweiz»</h3>
            <p style={{ margin: 0 }}>
              Eine Schule kann verlangen, dass für alle ihre Konten nur KI mit Standort Schweiz genutzt wird. Dann laufen das Erzeugen von
              Lernseiten, das Erzeugen von Bildern, der Lerncoach und der Assistent ausschliesslich über Infomaniak. Claude (Anthropic) und ChatGPT
              beziehungsweise gpt-image (OpenAI) sind für diese Konten ausgeblendet und auf dem Server gesperrt. Das Nachbessern von Bildern
              ist dann nicht verfügbar, weil es nur mit OpenAI funktioniert. Konten, Lernseiten und Gespräche mit dem Assistenten liegen weiterhin in der Datenbank in Frankfurt (EU).
              Den Schulmodus schalten wir auf Anfrage der Schule ein: <a href="mailto:info@edutecsol.ch">info@edutecsol.ch</a>.
            </p>
          </div>

          <h2>5. Freigabelinks, Schule und Pool</h2>
          <ul>
            <li>Ein <b>Freigabelink</b> macht eine Lernseite ohne Login erreichbar. Die Adresse ist nicht erratbar und für Suchmaschinen gesperrt, aber jede Person mit dem Link kann die Seite öffnen. Der Link lässt sich jederzeit zurückziehen.</li>
            <li>Mit der Sichtbarkeit <b>Meine Schule</b> sehen nur angemeldete Lehrpersonen derselben Institution die Seite mit Name der Autorin oder des Autors und können sie kopieren.</li>
            <li>Im <b>gemeinsamen Pool</b> sehen alle angemeldeten Lehrpersonen die Seite mit Name der Autorin oder des Autors und können sie kopieren. Das ist freiwillig und jederzeit widerrufbar.</li>
          </ul>

          <h2>6. Was Lehrpersonen beachten sollten</h2>
          <div className="card">
            <ul style={{ margin: 0 }}>
              <li><b>Kein Material mit Personendaten hochladen.</b> Klassenlisten, Noten, Namen von Lernenden oder Mitarbeitenden gehören nicht in das Upload-Feld. Der Text geht an einen KI-Anbieter.</li>
              <li><b>Keine Personendaten in den Assistenten schreiben.</b> Für Namen in Elternbriefen Platzhalter wie [NAME] verwenden und erst nach dem Kopieren ausfüllen.</li>
              <li><b>Bei sensiblen Inhalten Infomaniak wählen.</b> Dann bleibt die Verarbeitung in der Schweiz. Soll das für die ganze Schule gelten, kann die Schule den Schulmodus «KI nur Schweiz» verlangen.</li>
              <li><b>Urheberrecht prüfen.</b> Hochgeladene Lehrmittel müssen für diese Nutzung erlaubt sein. Eigene Unterlagen und kurze Auszüge für den Unterricht sind in der Regel unproblematisch.</li>
              <li><b>Erzeugte Lernseiten fachlich prüfen.</b> KI-Ergebnisse können Fehler enthalten. Vor dem Einsatz Lösungen und Feedback-Logik kontrollieren.</li>
              <li><b>Freigabelinks bewusst weitergeben.</b> Ein Link kann weitergeleitet werden. Für Lernende ist das unkritisch, weil keine Daten erhoben werden.</li>
            </ul>
          </div>

          <h2>7. Ihre Rechte</h2>
          <p>
            Sie können jederzeit Auskunft über Ihre gespeicherten Daten verlangen, sie berichtigen oder löschen lassen. Eigene Lernseiten löschen Sie selbst in der Sammlung.
            Die Löschung des Kontos beantragen Sie per E-Mail an <a href="mailto:info@edutecsol.ch">info@edutecsol.ch</a>. Mit dem Konto werden alle zugehörigen Lernseiten gelöscht.
          </p>

          <h2>8. Sicherheit</h2>
          <ul>
            <li>Verschlüsselte Übertragung (HTTPS) auf allen Seiten.</li>
            <li>Passwörter werden nur als bcrypt-Hash gespeichert.</li>
            <li>Zugang nur für freigeschaltete E-Mail-Adressen; Konten können befristet und gesperrt werden.</li>
            <li>Erzeugte Lernseiten sind nur für die eigene Lehrperson sichtbar, ausser sie werden bewusst freigegeben.</li>
          </ul>

          <h2>9. Änderungen</h2>
          <p>Diese Seite wird angepasst, wenn neue Funktionen oder Dienstleister dazukommen. Das Datum oben zeigt den Stand.</p>

          <p style={{ marginTop: "2rem" }}><Link href="/">← Zur Startseite</Link> · <Link href="/agb">AGB</Link></p>
        </div>
      </main>
      <Footer />
    </>
  );
}
