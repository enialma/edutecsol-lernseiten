import Link from "next/link";
import { LIMIT_BILDER, LIMITS, LIMITS_ALT, LIMITS_SCHULE } from "@/lib/quota";
import { CHF_REGULAER } from "@/lib/payrexx";
import { COACH_LIMIT_MONTH, COACH_LIMIT_MONTH_ALT } from "@/lib/coach";
import Topbar from "../Topbar";
import Footer from "../Footer";

const STAND = "25. Dezember 2026";
// MWST-Nummer der EDUTECSOL GmbH (Format CHE-123.456.789 MWST); leer = wird nicht angezeigt
const MWST_NR = "CHE-484.488.885 MWST";

export const metadata = { title: "AGB – EDUTECSOL Lernwege" };

export default function AgbPage() {
  return (
    <>
      <Topbar />
      <main>
        <div className="wrap legal" style={{ maxWidth: 820 }}>
          <p className="kicker">Rechtliches</p>
          <h1>Allgemeine Geschäftsbedingungen</h1>
          <p className="lead">Für den geschützten Bereich von lernwege.edutecsol.ch. Stand: {STAND}.</p>

          <h2>1. Anbieterin und Geltungsbereich</h2>
          <p>
            EDUTECSOL GmbH · Alte Landstrasse 152b · 6314 Unterägeri · Schweiz{MWST_NR ? ` · ${MWST_NR}` : ""}<br />
            <a href="mailto:info@edutecsol.ch">info@edutecsol.ch</a>
          </p>
          <p>
            Diese Bedingungen gelten für alle Personen, die einen kostenpflichtigen Zugang zum geschützten Bereich nutzen.
            Der Prompt-Generator und die Beispielseiten auf der Startseite sind ohne Konto und kostenlos nutzbar.
            Für Schulen und Teams mit Zugang auf Rechnung gilt ergänzend die jeweilige Offerte; bei Widersprüchen geht sie vor.
          </p>

          <h2>2. Leistung</h2>
          <ul>
            <li>Erzeugen differenzierter, interaktiver Lernseiten mit KI, pro Kalendermonat bis zu {LIMITS.claude} Lernseiten mit Claude, {LIMITS.openai} mit ChatGPT und {LIMITS.infomaniak} mit Infomaniak. Nicht genutzte Kontingente verfallen am Monatsende.</li>
            <li>Abos, die vor der Anpassung der Kontingente im Dezember 2026 abgeschlossen wurden, behalten die bisherigen Mengen ({LIMITS_ALT.claude} Lernseiten mit Claude, {COACH_LIMIT_MONTH_ALT} Nachrichten mit dem Lerncoach), solange das Abo ohne Unterbruch läuft.</li>
            <li>Schullizenz (auf Rechnung): pro Lehrperson und Kalendermonat bis zu {LIMITS_SCHULE.infomaniak} Lernseiten mit Infomaniak (Schweiz), {LIMITS_SCHULE.claude} mit Claude und {LIMITS_SCHULE.openai} mit ChatGPT; Anzahl Lehrpersonen gemäss Paket.</li>
            <li>Erzeugen von Bildern für Lernaufgaben mit KI, pro Kalendermonat bis zu {LIMIT_BILDER} Bilder (Erzeugen und Nachbessern zählen je einmal).</li>
            <li>Eigene Sammlung, Freigabelinks und Klassenlinks für Lernende, Teilen mit Kolleginnen und Kollegen. Das Abo ist personenbezogen für eine Lehrperson. Lernende nutzen freigegebene Lernseiten und Klassenlinks ohne eigenes Konto und ohne Kosten.</li>
            <li>Zusatzoption KI-Lerncoach (nur in den Abos «mit Lerncoach»): Lernende können auf freigegebenen Lernseiten Fragen stellen; der Coach gibt Hinweise und Gegenfragen, keine Lösungen. Bis zu {COACH_LIMIT_MONTH} Nachrichten pro Kalendermonat und Konto; Gespräche werden nicht gespeichert.</li>
            <li>Export als HTML-Datei und SCORM-Paket, Druck als PDF sowie die Anbindung an Moodle, soweit das jeweilige Moodle sie unterstützt.</li>
          </ul>
          <p>
            EDUTECSOL entwickelt die Plattform weiter und darf Funktionen anpassen, ersetzen oder die eingesetzten
            KI-Modelle wechseln, solange der wesentliche Nutzen erhalten bleibt.
          </p>

          <h2>3. Vertragsschluss und Konto</h2>
          <ul>
            <li>Der Vertrag kommt mit der erfolgreichen ersten Zahlung zustande. Danach wird das Konto freigeschaltet.</li>
            <li>Das Angebot richtet sich an Lehrpersonen und weitere Bildungsfachleute. Das Konto ist persönlich; Zugangsdaten dürfen nicht weitergegeben oder geteilt werden.</li>
            <li>Sie sind dafür verantwortlich, Ihr Passwort geheim zu halten und uns einen Missbrauch umgehend zu melden.</li>
          </ul>

          <h2>4. Preise und Zahlung</h2>
          <ul>
            <li>Einführungspreise für Bestellungen bis 31. Januar 2027: Monatsabo CHF 8, Jahresabo CHF 60, mit Lerncoach CHF 12 pro Monat bzw. CHF 90 pro Jahr. Für Bestellungen ab 1. Februar 2027: Monatsabo {CHF_REGULAER("month")}, Jahresabo {CHF_REGULAER("year")}, mit Lerncoach {CHF_REGULAER("month_coach")} pro Monat bzw. {CHF_REGULAER("year_coach")} pro Jahr. Alle Preise inklusive Schweizer Mehrwertsteuer. Ein laufendes Abo verlängert sich zum Preis, der bei der Bestellung galt.</li>
            <li>Schullizenz auf Rechnung (exkl. MWST, pro Jahr): Start bis 15 Lehrpersonen CHF 750, Klein bis 30 CHF 1 200, Mittel bis 80 CHF 2 400, Gross bis 150 CHF 3 600.</li>
            <li>Die Zahlung erfolgt im Voraus für die jeweilige Laufzeit über den Schweizer Zahlungsdienstleister Payrexx (TWINT, PostFinance, Kreditkarte). EDUTECSOL erhält und speichert keine Kartendaten.</li>
            <li>Preisänderungen werden mindestens 30 Tage im Voraus per E-Mail angekündigt und gelten frühestens ab der nächsten Laufzeit. Sie können vorher kündigen.</li>
          </ul>

          <h2>5. Laufzeit, Verlängerung und Kündigung</h2>
          <ul>
            <li>Das Abo verlängert sich automatisch um die gewählte Laufzeit (einen Monat oder ein Jahr), wenn es nicht vorher gekündigt wird.</li>
            <li>Sie können jederzeit auf das Ende der bezahlten Laufzeit kündigen: im geschützten Bereich unter «Abo kündigen» oder per E-Mail an <a href="mailto:info@edutecsol.ch">info@edutecsol.ch</a>. Der Zugang bleibt bis zum Ende der bezahlten Laufzeit bestehen.</li>
            <li>Bereits bezahlte Beträge werden bei einer Kündigung nicht anteilig zurückerstattet.</li>
            <li>Ein gesetzliches Widerrufsrecht für Online-Käufe besteht nach Schweizer Recht nicht. Aus Kulanz erstatten wir den Betrag vollständig zurück, wenn Sie innert 14 Tagen nach dem ersten Abschluss per E-Mail vom Vertrag zurücktreten.</li>
            <li>Kann eine Verlängerung nicht abgebucht werden, endet der Zugang nach Ablauf der bezahlten Laufzeit.</li>
            <li>EDUTECSOL kann das Abo auf das Ende einer Laufzeit kündigen und bei schwerem Verstoss gegen diese Bedingungen den Zugang sofort sperren.</li>
          </ul>

          <h2>6. Ihre Inhalte und die erzeugten Lernseiten</h2>
          <ul>
            <li>Sie laden nur Material hoch, das Sie für diesen Zweck verwenden dürfen, und keine Unterlagen mit Personendaten von Lernenden oder Dritten.</li>
            <li>Die Rechte an Ihrem Material bleiben bei Ihnen. Die erzeugten Lernseiten dürfen Sie zeitlich unbegrenzt im Unterricht einsetzen, anpassen und weitergeben, auch nach dem Ende des Abos.</li>
            <li>Wenn Sie eine Lernseite für Ihre Schule oder im gemeinsamen Pool freigeben, dürfen die berechtigten Lehrpersonen sie ansehen, kopieren und im eigenen Unterricht einsetzen. Die Freigabe können Sie jederzeit zurückziehen; bereits erstellte Kopien bleiben bestehen.</li>
            <li>Nicht erlaubt sind die automatisierte Massenerzeugung, der Weiterverkauf des Zugangs und jede Nutzung für rechtswidrige Inhalte.</li>
          </ul>

          <h2>7. KI-Ergebnisse</h2>
          <p>
            Lernseiten werden von KI-Modellen erzeugt und können fachliche Fehler, ungenaue Lösungen oder unpassende
            Formulierungen enthalten. Sie prüfen jede Lernseite vor dem Einsatz im Unterricht. EDUTECSOL übernimmt keine
            Gewähr für die inhaltliche Richtigkeit, Vollständigkeit oder Eignung für einen bestimmten Lehrplan.
          </p>

          <h2>8. Verfügbarkeit</h2>
          <p>
            EDUTECSOL bemüht sich um einen zuverlässigen Betrieb, garantiert aber keine ununterbrochene Verfügbarkeit.
            Wartungen sowie Störungen bei Hosting-, KI- oder Zahlungsanbietern können den Dienst vorübergehend einschränken.
          </p>

          <h2>9. Haftung</h2>
          <p>
            EDUTECSOL haftet für Schäden aus absichtlichem oder grobfahrlässigem Verhalten. Im Übrigen ist die Haftung,
            soweit gesetzlich zulässig, ausgeschlossen, insbesondere für indirekte Schäden, Folgeschäden, Datenverlust und
            Schäden aus dem Einsatz ungeprüfter Lernseiten.
          </p>

          <h2>10. Datenschutz</h2>
          <p>Welche Daten wir bearbeiten und welche Dienstleister beteiligt sind, steht in der <Link href="/datenschutz">Datenschutzerklärung</Link>.</p>

          <h2>11. Nach dem Ende des Abos</h2>
          <p>
            Nach Ablauf können Sie sich nicht mehr anmelden. Laden Sie Lernseiten, die Sie weiter brauchen, vorher herunter.
            Konto und Lernseiten bleiben gespeichert, bis Sie die Löschung verlangen oder EDUTECSOL das Konto nach
            vorgängiger Ankündigung per E-Mail löscht. Bestehende Freigabelinks bleiben bis dahin erreichbar.
          </p>

          <h2>12. Änderungen dieser Bedingungen</h2>
          <p>
            Änderungen werden mindestens 30 Tage vor Inkrafttreten per E-Mail mitgeteilt. Wenn Sie nicht einverstanden
            sind, können Sie auf das Ende der laufenden Laufzeit kündigen; andernfalls gelten die neuen Bedingungen ab der nächsten Laufzeit.
          </p>

          <h2>13. Anwendbares Recht und Gerichtsstand</h2>
          <p>
            Es gilt Schweizer Recht. Gerichtsstand ist der Sitz der EDUTECSOL GmbH. Zwingende Gerichtsstände, insbesondere
            für Konsumentinnen und Konsumenten, bleiben vorbehalten.
          </p>

          <p style={{ marginTop: "2rem" }}><Link href="/zugang">← Zum Zugang</Link></p>
        </div>
      </main>
      <Footer />
    </>
  );
}
