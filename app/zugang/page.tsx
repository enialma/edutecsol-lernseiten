import Link from "next/link";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { prepareSignup } from "@/lib/billing";
import { LIMIT_BILDER, LIMITS, LIMITS_SCHULE } from "@/lib/quota";
import { CHF, CHF_REGULAER, createCheckout, isIntro, payrexxReady, PLANS, type Plan } from "@/lib/payrexx";
import { COACH_LIMIT_MONTH, COACH_NAME, IS_GENERIC } from "@/lib/coach";
import { LIMIT_ASSISTENT } from "@/lib/assistent";
import Topbar from "../Topbar";
import Footer from "../Footer";

export const dynamic = "force-dynamic";
export const metadata = { title: "Zugang – EDUTECSOL Lernwege" };

async function buy(fd: FormData) {
  "use server";
  const email = String(fd.get("email") ?? "").trim();
  const name = String(fd.get("name") ?? "").trim();
  const password = String(fd.get("password") ?? "");
  const plan: Plan = (PLANS as readonly string[]).includes(String(fd.get("plan"))) ? (String(fd.get("plan")) as Plan) : "year";
  const fail = (m: string) => redirect(`/zugang?fehler=${encodeURIComponent(m)}`);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fail("Bitte eine gültige E-Mail-Adresse angeben.");
  if (password && password.length < 8) fail("Das Passwort braucht mindestens 8 Zeichen.");
  if (fd.get("agb") !== "1") fail("Bitte die AGB bestätigen.");
  let url: string;
  try {
    const { userId } = await prepareSignup(email, name, password);
    const h = await headers();
    const origin = `${h.get("x-forwarded-proto") ?? "https"}://${h.get("x-forwarded-host") ?? h.get("host")}`;
    url = await createCheckout({ userId, email, plan, origin });
  } catch (e) {
    console.error("Zugang kaufen fehlgeschlagen", e);
    return fail(e instanceof Error && !e.message.startsWith("Payrexx") ? e.message : "Die Bezahlseite konnte nicht geöffnet werden. Bitte später erneut versuchen.");
  }
  redirect(url);
}

export default async function ZugangPage({ searchParams }: { searchParams: Promise<{ status?: string; fehler?: string }> }) {
  const { status, fehler } = await searchParams;
  const ready = payrexxReady();

  return (
    <>
      <Topbar active="zugang" />
      <main>
        <div className="wrap">
          <p className="kicker">Geschützter Bereich</p>
          <h1>Zugang für Lehrpersonen</h1>
          <p className="lead">
            Lernseiten direkt mit KI erzeugen, sammeln, mit Lernenden und Kolleginnen teilen, als PDF drucken oder
            für Moodle exportieren. Kostet so viel wie ein Kaffee im Monat.
          </p>

          {status === "danke" && (
            <div className="msg ok">
              Vielen Dank, die Zahlung ist eingegangen. Dein Zugang wird in wenigen Sekunden freigeschaltet.{" "}
              <Link href="/login">Jetzt anmelden</Link>
            </div>
          )}
          {status === "abgebrochen" && <div className="msg err">Die Zahlung wurde abgebrochen. Es wurde nichts belastet.</div>}
          {fehler && <div className="msg err">{fehler}</div>}

          <div className="grid two">
            <div className="card">
              <p className="kicker">Einzelperson</p>
              <h2 style={{ marginTop: 0 }}>{CHF("month")} pro Monat oder {CHF("year")} pro Jahr</h2>
              <p className="small-note" style={{ marginTop: "-.4rem" }}>{isIntro()
                ? `Einführungspreise, gültig für Bestellungen bis 31. Januar 2027, danach ${CHF_REGULAER("month")} pro Monat oder ${CHF_REGULAER("year")} pro Jahr. Dein Preis bleibt, solange das Abo läuft. Preise inklusive Mehrwertsteuer.`
                : "Preise inklusive Mehrwertsteuer."}</p>
              <ul>
                <li><b>Das Abo gilt für eine Lehrperson.</b> Lernende brauchen kein Konto und zahlen nichts, sie öffnen die Seiten über den Freigabelink oder den Klassenlink</li>
                <li>Pro Monat {LIMITS.claude} Lernseiten mit Claude, {LIMITS.openai} mit ChatGPT und {LIMITS.infomaniak} mit Infomaniak (Schweiz)</li>
                <li>Assistent für Fallbeispiele, Prüfungsfragen, Lektionsplanung und mehr: {LIMIT_ASSISTENT} Nachrichten pro Monat</li>
                <li>{LIMIT_BILDER} Bilder pro Monat für deine Lernaufgaben, mit KI erzeugt</li>
                <li>Eigene Sammlung, Freigabelink mit QR-Code, gemeinsamer Pool</li>
                <li>PDF zum Drucken, SCORM-Paket und Moodle-Anbindung</li>
                <li>Verlängert sich automatisch, jederzeit auf das Ende der Laufzeit kündbar</li>
                <li><b>Zusatzoption Lerncoach{IS_GENERIC ? "" : ` «${COACH_NAME}»`}:</b> Lernende stellen auf deinen Lernseiten Fragen, der Coach antwortet mit Gegenfragen und gestufter Hilfe, ohne Lösungen zu verraten. Bis {COACH_LIMIT_MONTH} Nachrichten pro Monat. Im Monatsabo {CHF("month_coach")}, im Jahresabo {CHF("year_coach")}.</li>
              </ul>
              {ready ? (
                <form action={buy}>
                  <label>Laufzeit</label>
                  <select name="plan" defaultValue="year">
                    <option value="year">Jahresabo – {CHF("year")} pro Jahr</option>
                    <option value="month">Monatsabo – {CHF("month")} pro Monat</option>
                    <option value="year_coach">Jahresabo mit Lerncoach – {CHF("year_coach")} pro Jahr</option>
                    <option value="month_coach">Monatsabo mit Lerncoach – {CHF("month_coach")} pro Monat</option>
                  </select>
                  <label>E-Mail *</label>
                  <input name="email" type="email" required autoComplete="email" />
                  <label>Name</label>
                  <input name="name" autoComplete="name" />
                  <label>Passwort (mindestens 8 Zeichen)</label>
                  <input name="password" type="password" minLength={8} autoComplete="new-password" />
                  <p className="small-note">
                    Mit einem Microsoft-365-Schulkonto unter derselben E-Mail-Adresse kannst du dich auch ohne Passwort
                    anmelden. Besteht das Konto bereits, wird es nur verlängert; Name und Passwort bleiben unverändert.
                  </p>
                  <label style={{ display: "flex", gap: ".5rem", alignItems: "flex-start", fontWeight: 400 }}>
                    <input type="checkbox" name="agb" value="1" required style={{ width: "auto", marginTop: ".25rem" }} />
                    <span>Ich akzeptiere die <Link href="/agb">AGB</Link> und habe die <Link href="/datenschutz">Datenschutzerklärung</Link> gelesen.</span>
                  </label>
                  <div style={{ marginTop: "1rem" }}><button className="btn terra">Weiter zur Bezahlung</button></div>
                  <p className="small-note" style={{ marginTop: ".6rem" }}>Die Zahlung läuft über Payrexx (Schweiz) – mit TWINT, PostFinance oder Karte. Wir sehen und speichern keine Kartendaten.</p>
                </form>
              ) : (
                <p className="small-note">
                  Die Online-Bezahlung wird in Kürze freigeschaltet. Bis dahin: <a href="mailto:info@edutecsol.ch">info@edutecsol.ch</a>
                </p>
              )}
            </div>

            <div className="card">
              <p className="kicker">Schule oder Team</p>
              <h2 style={{ marginTop: 0 }}>Schullizenz auf Rechnung</h2>
              <ul>
                <li><b>Start</b> bis 15 Lehrpersonen, z. B. eine Fachschaft: CHF 750 pro Jahr</li>
                <li><b>Klein</b> bis 30 Lehrpersonen: CHF 1&#8239;200 pro Jahr</li>
                <li><b>Mittel</b> bis 80 Lehrpersonen: CHF 2&#8239;400 pro Jahr</li>
                <li><b>Gross</b> bis 150 Lehrpersonen: CHF 3&#8239;600 pro Jahr</li>
              </ul>
              <ul>
                <li>Zugang für alle Lehrpersonen mit der Schul-Adresse, ohne einzelne Abos</li>
                <li>Pro Lehrperson und Monat {LIMITS_SCHULE.infomaniak} Lernseiten mit KI aus der Schweiz (Infomaniak), dazu {LIMITS_SCHULE.claude} mit Claude</li>
                <li>Ebenfalls pro Lehrperson und Monat: {LIMIT_ASSISTENT} Nachrichten mit dem Assistenten und {LIMIT_BILDER} Bilder</li>
                <li>60 Minuten Online-Einführung fürs Kollegium inbegriffen</li>
                <li>Lernseiten nur innerhalb der eigenen Schule teilen</li>
                <li>Anmeldung mit dem Microsoft-365-Schulkonto, auf Wunsch KI nur aus der Schweiz</li>
              </ul>
              <p className="small-note">Preise exkl. MWST, eine Rechnung pro Jahr.</p>
              <p>Schreib uns für ein Angebot: <a href="mailto:info@edutecsol.ch">info@edutecsol.ch</a></p>
              <p className="small-note">Schon freigeschaltet? <Link href="/login">Zur Anmeldung</Link></p>
            </div>
          </div>
        </div>
      </main>
      <Footer />
    </>
  );
}
