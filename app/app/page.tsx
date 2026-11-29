import Link from "next/link";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { billingOf, clearSubscription } from "@/lib/billing";
import { listGruppen } from "@/lib/gruppen";
import { listPages } from "@/lib/pages";
import { isSwissOnly, schoolLicenseOf } from "@/lib/users";
import { cancelSubscription } from "@/lib/payrexx";
import { PROVIDER_LABELS, providersFor, type Provider } from "@/lib/ai";
import { imageQuotaFor, quotaFor } from "@/lib/quota";
import { kontZahl } from "@/lib/kontingent";
import AppShell from "../AppShell";
import { laufenderAuftrag, nachbesserungenZu, offeneBilder, offeneErzeugungen } from "@/lib/auftraege";
import AuftragLauf from "./AuftragLauf";
import AuftragAbgleich from "./AuftragAbgleich";
import CopyButton from "./seiten/[id]/CopyButton";

export const dynamic = "force-dynamic";

// Die fünf Seitentypen, wie sie «Neue Seite erzeugen» kennt (Parameter ?typ=…); jeder Typ hat seine Farbe (Klasse t-<typ>)
const TYPEN: { typ: string; name: string; text: string; bild: string }[] = [
  { typ: "lernseite", name: "Lernseite", text: "Eine Kernaufgabe, mehrere Zugänge", bild: "/img/beispiele/beispiel-lernseite.jpg" },
  { typ: "arbeitsblatt", name: "Arbeitsblatt", text: "Dieselben Zugänge, für Papier", bild: "/img/beispiele/degressive-abschreibung.jpg" },
  { typ: "pruefung", name: "Prüfungsvorbereitung", text: "Lernziele, Übungsprüfung, Lücken", bild: "/img/beispiele/beispiel-pruefung.jpg" },
  { typ: "spiel", name: "Lernspiel", text: "Vier Levels, Punkte und Serie", bild: "/img/beispiele/beispiel-lernspiel.jpg" },
  { typ: "hilfe", name: "Lernhilfe", text: "Merkblatt, Lernkarten, Glossar", bild: "/img/beispiele/beispiel-lernhilfe.jpg" },
];
const TYP_NAME: Record<string, string> = Object.fromEntries(TYPEN.map((t) => [t.typ, t.name]));
const typOf = (params: unknown) => ((params as { typ?: string })?.typ && TYP_NAME[(params as { typ: string }).typ] ? (params as { typ: string }).typ : "lernseite");

// Kontingent-Karten: Name, Zusatz und Balkenfarbe je Anbieter
const QUOTA_INFO: Record<Provider, { name: string; sub: string; cls: string }> = {
  infomaniak: { name: "KI aus der Schweiz", sub: "Infomaniak", cls: "q-ch" },
  claude: { name: PROVIDER_LABELS.claude, sub: "für besonders anspruchsvolle Seiten", cls: "q-claude" },
  openai: { name: PROVIDER_LABELS.openai, sub: "OpenAI", cls: "q-openai" },
};

export default async function AppHome({ searchParams }: { searchParams: Promise<{ abo?: string }> }) {
  const { abo } = await searchParams;
  const session = await auth();
  const u = session!.user;
  const userId = Number(u.id);
  const isAdmin = u.role === "admin";
  const [billing, pages, gruppen, schule, quota, bilder, swissOnly, schulSeiten] = await Promise.all([
    billingOf(userId), listPages(userId, "mine"), listGruppen(userId), schoolLicenseOf(userId),
    quotaFor(userId, isAdmin), imageQuotaFor(userId, isAdmin), isSwissOnly(userId), listPages(userId, "school"),
  ]);
  const zuletzt = pages.slice(0, 4);
  const ausSchule = schulSeiten.filter((p) => p.user_id !== userId).slice(0, 3);
  // Aufträge im Hintergrund: laufende oder fehlgeschlagene Erzeugungen zuerst, Nachbessern bei der jeweiligen Seite
  const [offene, nb, meinLauf, bilderOffen, bildLauf] = await Promise.all([
    offeneErzeugungen(userId), nachbesserungenZu(zuletzt.map((p) => p.id), userId), laufenderAuftrag(userId),
    offeneBilder(userId), laufenderAuftrag(userId, "bild"),
  ]);
  const neu = pages.length === 0 && offene.length === 0;

  const h = await headers();
  const origin = `${h.get("x-forwarded-proto") ?? "https"}://${h.get("x-forwarded-host") ?? h.get("host")}`;
  const vorname = (u.name || u.email || "").split(/[\s@]/)[0];
  const heute = new Date().toLocaleDateString("de-CH", { weekday: "long", day: "numeric", month: "long", timeZone: "Europe/Zurich" });
  const status = schule
    ? `Schullizenz ${schule.name} · gültig bis ${schule.until}`
    : billing.subscriptionId ? "Abo aktiv" : billing.validUntil ? `Zugang bis ${billing.validUntil}` : isAdmin ? "Admin" : null;
  // Mit Schullizenz oder «KI nur Schweiz» steht Infomaniak vorne
  const providers = providersFor(swissOnly).sort((a, b) => (schule || swissOnly ? Number(b === "infomaniak") - Number(a === "infomaniak") : 0));
  const [jahr, mon] = new Date().toLocaleDateString("en-CA", { year: "numeric", month: "numeric", timeZone: "Europe/Zurich" }).split("-").map(Number);
  const reset = mon === 12 ? `1.1.${jahr + 1}` : `1.${mon + 1}.`;
  void jahr;

  const cancel = async () => {
    "use server";
    const s = await auth();
    const b = await billingOf(Number(s!.user.id));
    if (!b.subscriptionId) return;
    let result = "gekuendigt";
    try {
      await cancelSubscription(b.subscriptionId);
      await clearSubscription(b.subscriptionId);
    } catch (e) {
      console.error("Abo kündigen fehlgeschlagen", e);
      result = "fehler";
    }
    redirect(`/app?abo=${result}`);
  };

  const balken = (used: number, limit: number | null) => (limit ? Math.min(100, Math.round((used / limit) * 100)) : 0);

  return (
    <AppShell active="start">
      <AuftragAbgleich bekannt={meinLauf?.id ?? null} />
      <AuftragAbgleich bekannt={bildLauf?.id ?? null} bereich="bild" />

      <header className="dash-hero">
        <div className="dash-hero-text">
          <span className="dash-eyebrow">{neu ? "Willkommen" : heute}</span>
          <h1>{neu ? `Schön, dass du da bist, ${vorname}` : `Guten Tag, ${vorname}`}</h1>
          {neu && schule && (
            <p>Deine Schule, {schule.name}, hat eine Schullizenz. Du kannst sofort loslegen. In drei Schritten hast du deine erste Seite bei der Klasse.</p>
          )}
          {neu && !schule && <p>In drei Schritten hast du deine erste Seite bei der Klasse.</p>}
          {status && !neu && <span className="dash-chip">{status}</span>}
        </div>
        {!neu && (
          <Link className="dash-cta" href="/app/erzeugen">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
            Neue Seite erzeugen
          </Link>
        )}
      </header>

      {abo === "gekuendigt" && <div className="msg ok">Dein Abo ist gekündigt. Es wird nichts mehr abgebucht.</div>}
      {abo === "fehler" && (
        <div className="msg err">
          Die Kündigung hat nicht geklappt. Bitte schreib an <a href="mailto:info@edutecsol.ch">info@edutecsol.ch</a>, wir kündigen für dich.
        </div>
      )}

      {neu ? (
        <>
          <section className="dash-steps" aria-label="Erste Schritte">
            <div className="dash-step s1">
              <span className="dash-num" aria-hidden="true">1</span>
              <h2>Erste Seite erzeugen</h2>
              <p>Thema, Stufe und Lernziel eingeben, Material hochladen, wenn du welches hast. Nach etwa zwei Minuten ist die Seite fertig.</p>
              <Link className="btn terra" href="/app/erzeugen">Jetzt erzeugen</Link>
            </div>
            <div className="dash-step s2">
              <span className="dash-num" aria-hidden="true">2</span>
              <h2>Für die Klasse freigeben</h2>
              <p>Ein Link oder QR-Code genügt. Lernende brauchen kein Konto. Zum Drucken gibt es jede Seite auch als PDF.</p>
            </div>
            <div className="dash-step s3">
              <span className="dash-num" aria-hidden="true">3</span>
              <h2>Klassenlink anlegen</h2>
              <p>Ein fester Link pro Klasse. Neue Seiten erscheinen dort automatisch, du verteilst den Link nur einmal.</p>
            </div>
          </section>
          {(schule || swissOnly) && (
            <section className="dash-tip" aria-label="Gut zu wissen">
              <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6z" /><path d="M9 12l2 2 4-4" /></svg>
              <p>
                <b>KI aus der Schweiz ist vorausgewählt.</b> Deine Seiten entstehen mit Infomaniak (Rechenzentrum in der Schweiz)
                {quota.infomaniak.limit ? `, ${quota.infomaniak.limit} pro Monat` : ""}.
                {!swissOnly && quota.claude.limit ? ` Für besonders anspruchsvolle Seiten stehen dir zusätzlich ${quota.claude.limit} mit Claude zur Verfügung.` : ""}
              </p>
            </section>
          )}
          <section aria-labelledby="h-bsp" className="dash-sec">
            <div className="dash-sec-head">
              <h2 id="h-bsp">Zum Anschauen</h2>
              <a className="more" href="/lernseiten-beispiele.html">Alle Beispiele</a>
            </div>
            <div className="dash-types">
              {TYPEN.map((t) => (
                <a key={t.typ} className={`dash-type t-${t.typ}`} href="/lernseiten-beispiele.html">
                  <img src={t.bild} alt="" loading="lazy" />
                  <span><b>{t.name}</b><small>{t.text}</small></span>
                </a>
              ))}
            </div>
          </section>
        </>
      ) : (
        <>
          <section className="dash-quota" aria-label="Kontingent diesen Monat">
            {providers.map((p) => (
              <div key={p} className={`dash-q ${QUOTA_INFO[p].cls}`}>
                <span className="dash-q-top"><b>{QUOTA_INFO[p].name}</b><span>{quota[p].limit ? `${kontZahl(quota[p].used)} von ${quota[p].limit}` : `${kontZahl(quota[p].used)} genutzt`}</span></span>
                <span className="dash-bar"><span style={{ width: `${balken(quota[p].used, quota[p].limit)}%` }} /></span>
                <small>{QUOTA_INFO[p].sub}{p === providers[0] && (schule || swissOnly) ? " · vorausgewählt" : ""}</small>
              </div>
            ))}
            <div className="dash-q q-bild">
              <span className="dash-q-top"><b>Bilder</b><span>{bilder.limit ? `${bilder.used} von ${bilder.limit}` : `${bilder.used} genutzt`}</span></span>
              <span className="dash-bar"><span style={{ width: `${balken(bilder.used, bilder.limit)}%` }} /></span>
              <small>wird am {reset} zurückgesetzt</small>
            </div>
          </section>

          <section aria-labelledby="h-typ" className="dash-sec">
            <h2 id="h-typ">Was soll entstehen?</h2>
            <div className="dash-types">
              {TYPEN.map((t) => (
                <Link key={t.typ} className={`dash-type t-${t.typ}`} href={`/app/erzeugen?typ=${t.typ}`}>
                  <img src={t.bild} alt="" loading="lazy" />
                  <span><b>{t.name}</b><small>{t.text}</small></span>
                </Link>
              ))}
            </div>
          </section>

          <div className="cols dash-cols">
            <section className="wide dash-sec" aria-labelledby="h-weiter">
              <div className="dash-sec-head">
                <h2 id="h-weiter">Weiterarbeiten</h2>
                <Link className="more" href="/app/seiten">Ganze Sammlung</Link>
              </div>
              <div className="dash-cards">
                {offene.map((a) => {
                  const typ = a.typ && TYP_NAME[a.typ] ? a.typ : "lernseite";
                  return a.status === "laeuft" ? (
                    <article key={`a${a.id}`} className="dash-card laufend">
                      <span className="dash-card-label">Läuft gerade</span>
                      <b>{a.titel}</b>
                      <small>{[TYP_NAME[typ], a.fach, a.stufe].filter(Boolean).join(" · ")}</small>
                      <AuftragLauf id={a.id} text="In Generierung …" fortschritt={a.fortschritt} sekunden={a.sekunden} art="erzeugen" />
                    </article>
                  ) : (
                    <Link key={`a${a.id}`} className="dash-card fehler" href={`/app/erzeugen?von=${a.id}`}>
                      <span className="dash-card-label">Erzeugen fehlgeschlagen</span>
                      <b>{a.titel}</b>
                      <small>Angaben anpassen und nochmals erzeugen</small>
                    </Link>
                  );
                })}
                {zuletzt.slice(0, Math.max(0, 4 - offene.length)).map((p) => {
                  const typ = typOf(p.params);
                  const meta = [p.fach, p.stufe, p.created_at.slice(8, 10) + "." + p.created_at.slice(5, 7) + "."].filter(Boolean).join(" · ");
                  const status = p.share_token ? ["frei", "Freigegeben"] : p.pool ? ["pool", "Im Pool"] : p.school ? ["pool", "Meine Schule"] : ["priv", "Privat"];
                  const lauf = nb.get(p.id);
                  return (
                    <article key={p.id} className={`dash-card t-${typ}`}>
                      <span className="dash-card-band">{TYP_NAME[typ]}</span>
                      <span className="dash-card-head">
                        <Link href={`/app/seiten/${p.id}`}><b>{p.title}</b></Link>
                        <span className={`tag ${status[0]}`}>{status[1]}</span>
                      </span>
                      <small>{meta}{p.coach ? " · Coach an" : ""}</small>
                      {lauf?.status === "laeuft" && <AuftragLauf id={lauf.id} text="Wird nachgebessert …" fortschritt={lauf.fortschritt} sekunden={lauf.sekunden} art="nachbessern" />}
                      {lauf?.status === "fehler" && <span className="lauf-fehler">Nachbessern fehlgeschlagen</span>}
                      <span className="dash-acts">
                        {p.share_token ? (
                          <>
                            <CopyButton text={`${origin}/s/${p.share_token}`} className="btn small ghost" />
                            <Link className="btn small ghost" href={`/app/seiten/${p.id}`}>QR-Code</Link>
                          </>
                        ) : (
                          <Link className="btn small ghost" href={`/app/seiten/${p.id}`}>Freigeben</Link>
                        )}
                        <Link className="btn small ghost" href={`/app/seiten/${p.id}`}>Öffnen</Link>
                      </span>
                    </article>
                  );
                })}
              </div>
            </section>

            <div className="narrow dash-side">
              <section className="dash-box kl" aria-labelledby="h-kl">
                <h2 id="h-kl">Meine Klassen</h2>
                {gruppen.length === 0 ? (
                  <p>Mit einem Klassenlink gibst du alle freigegebenen Seiten über einen einzigen Link weiter.</p>
                ) : (
                  <ul className="klist">
                    {gruppen.slice(0, 5).map((g) => (
                      <li key={g.id}>
                        <Link href={`/app/gruppen/${g.id}`}>{g.name}</Link>
                        <span>{g.seiten === 1 ? "1 Seite" : `${g.seiten} Seiten`}</span>
                      </li>
                    ))}
                  </ul>
                )}
                <Link className="more" href="/app/gruppen">{gruppen.length === 0 ? "Klassenlink anlegen" : "Klassen und Gruppen verwalten"}</Link>
              </section>

              {(schule || ausSchule.length > 0) && (
                <section className="dash-box schule" aria-labelledby="h-schule">
                  <h2 id="h-schule">Aus meiner Schule</h2>
                  {ausSchule.length === 0 ? (
                    <p>Noch keine geteilten Seiten. Gib eine Seite für «Meine Schule» frei, dann sehen sie deine Kolleginnen und Kollegen hier.</p>
                  ) : (
                    <>
                      <p>Von Kolleginnen und Kollegen geteilt. Übernehmen und anpassen.</p>
                      <ul className="klist stacked">
                        {ausSchule.map((p) => (
                          <li key={p.id}>
                            <Link href={`/app/seiten/${p.id}`}>{p.title}</Link>
                            <span>{TYP_NAME[typOf(p.params)]}{p.owner_name ? ` · ${p.owner_name}` : ""}</span>
                          </li>
                        ))}
                      </ul>
                    </>
                  )}
                  <Link className="more" href="/app/seiten?modus=schule">Alle Seiten der Schule</Link>
                </section>
              )}

              <section className="dash-box wz" aria-labelledby="h-wz">
                <h2 id="h-wz">Bilder und Werkzeuge</h2>
                {/* Bilder im Hintergrund: laufend mit Ladekreis, fehlgeschlagen mit Link zum Formular (alle Angaben übernommen) */}
                {bilderOffen.map((a) => a.status === "laeuft"
                  ? <p key={a.id} className="box-text"><AuftragLauf id={a.id} text={`Bild «${a.titel}» entsteht …`} fortschritt={0} sekunden={a.sekunden} art="bild" /></p>
                  : <p key={a.id} className="box-text"><Link className="lauf-fehler" href={`/app/bilder/erzeugen?von=${a.id}`}>Bild «{a.titel}» fehlgeschlagen, Angaben anpassen und nochmals erzeugen</Link></p>)}
                <ul className="klist links">
                  <li><Link href="/app/bilder/erzeugen">Bild erzeugen</Link></li>
                  <li><Link href="/app/bilder">Meine Bilder</Link></li>
                  <li><a href="/prompt-generator-v2.html">Prompt-Generator</a></li>
                  <li><a href="/bild-generator.html">Bildprompt-Generator</a></li>
                </ul>
              </section>
            </div>
          </div>
        </>
      )}

      {billing.subscriptionId ? (
        <section className="box pad abo" aria-labelledby="h-abo">
          <h2 id="h-abo">Dein Abo</h2>
          <p className="box-text">Dein Abo läuft und verlängert sich automatisch{billing.validUntil ? ` (bezahlt bis ${billing.validUntil})` : ""}.</p>
          <p className="small-note">Zusatzoption Lerncoach für Lernende: im Abo «mit Lerncoach» enthalten. Wechsel vom laufenden Abo per Mail an <a href="mailto:info@edutecsol.ch">info@edutecsol.ch</a>, wir schalten frei und passen die Abrechnung an.</p>
          <details>
            <summary>Abo kündigen</summary>
            <form action={cancel}>
              <p className="small-note">Es wird nicht mehr abgebucht. Dein Zugang bleibt bis zum Ende der bezahlten Laufzeit bestehen.</p>
              <button className="btn small ghost">Jetzt kündigen</button>
            </form>
          </details>
        </section>
      ) : schule ? null : billing.validUntil ? (
        <section className="box pad abo row-between" aria-label="Dein Zugang">
          <span>Dein Zugang gilt bis {billing.validUntil} und verlängert sich nicht automatisch.</span>
          <Link className="btn ghost" href="/zugang">Abo abschliessen</Link>
        </section>
      ) : null}
    </AppShell>
  );
}
