import Link from "next/link";
import { LIMIT_BILDER, LIMITS, LIMITS_ALT, LIMITS_SCHULE, usageByUser } from "@/lib/quota";
import { LICENSE_PLANS, listInstitutions, listUsers } from "@/lib/users";
import AppShell from "../../AppShell";
import {
  createInstitutionAction, createUserAction, deleteInstitutionAction, deleteUserAction, renameInstitutionAction,
  resetTenantAction, setInstitutionAction, setLicenseAction, setPasswordAction, swissOnlyAction, toggleActiveAction, toggleCoachAction,
} from "./actions";

export const dynamic = "force-dynamic";

type Bereich = "zugaenge" | "institutionen" | "nutzung";

export default async function BenutzerPage({ searchParams }: { searchParams: Promise<{ bereich?: string }> }) {
  const sp = await searchParams;
  const bereich: Bereich = sp.bereich === "institutionen" || sp.bereich === "nutzung" ? sp.bereich : "zugaenge";
  const [users, usage, institutions] = await Promise.all([listUsers(), usageByUser(), listInstitutions()]);
  const total = usage.reduce((t, u) => ({ pages: t.pages + u.pages, input_tokens: t.input_tokens + u.input_tokens, output_tokens: t.output_tokens + u.output_tokens }), { pages: 0, input_tokens: 0, output_tokens: 0 });
  const nf = (n: number) => n.toLocaleString("de-CH");
  const heute = new Date().toISOString().slice(0, 10);
  const tabs: [Bereich, string][] = [["zugaenge", `Zugänge (${users.length})`], ["institutionen", `Institutionen (${institutions.length})`], ["nutzung", "Nutzung"]];

  return (
    <AppShell active="benutzer">
      <header className="page-head tight">
        <div>
          <h1>Benutzer</h1>
          <p>
            Nur hier eingetragene und aktive E-Mail-Adressen können sich anmelden, mit Microsoft 365 oder, wenn ein
            Passwort gesetzt ist, mit Passwort.
          </p>
        </div>
      </header>

      <nav className="ltabs" aria-label="Bereich">
        {tabs.map(([b, label]) => (
          <Link key={b} href={`/admin/benutzer?bereich=${b}`} className={bereich === b ? "on" : undefined} aria-current={bereich === b ? "page" : undefined}>{label}</Link>
        ))}
      </nav>

      {bereich === "zugaenge" && (
        <>
          <form action={createUserAction} className="adm-new">
            <fieldset className="fs">
              <legend>Neuen Zugang anlegen</legend>
              <div className="form-grid">
                <div><label htmlFor="u-email">E-Mail *</label><input id="u-email" name="email" type="email" required /></div>
                <div><label htmlFor="u-name">Name</label><input id="u-name" name="name" /></div>
                <div>
                  <label htmlFor="u-inst">Institution</label>
                  <select id="u-inst" name="institution_id" defaultValue="">
                    <option value="">keine</option>
                    {institutions.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}
                  </select>
                </div>
                <div><label htmlFor="u-bis">Gültig bis (optional)</label><input id="u-bis" name="valid_until" type="date" /></div>
                <div>
                  <label htmlFor="u-rolle">Rolle</label>
                  <select id="u-rolle" name="role" defaultValue="user">
                    <option value="user">Lehrperson</option>
                    <option value="admin">Admin</option>
                  </select>
                </div>
                <div><label htmlFor="u-pw">Passwort (leer = nur Microsoft-Login)</label><input id="u-pw" name="password" type="text" autoComplete="off" minLength={8} /></div>
              </div>
              <label htmlFor="u-notiz">Notiz</label>
              <input id="u-notiz" name="notes" />
              <div className="form-acts"><button className="btn terra">Zugang anlegen</button></div>
            </fieldset>
          </form>

          <section className="box" aria-labelledby="h-zu">
            <div className="box-head">
              <h2 id="h-zu">Alle Zugänge</h2>
              <span className="soft-count">{users.length === 1 ? "1 Konto" : `${users.length} Konten`}</span>
            </div>
            {users.length === 0 ? (
              <p className="box-empty">Noch keine Benutzer. Admins aus ADMIN_EMAILS werden beim ersten Login automatisch angelegt.</p>
            ) : (
              <div className="ltable-wrap">
                <table className="ltable adm">
                  <thead>
                    <tr><th scope="col">Konto</th><th scope="col">Institution</th><th scope="col">Rolle und Status</th><th scope="col">Login</th><th scope="col">Passwort</th><th scope="col" className="r">Aktionen</th></tr>
                  </thead>
                  <tbody>
                    {users.map((u) => (
                      <tr key={u.id}>
                        <th scope="row">
                          <span className="ltitle">
                            <b>{u.name || u.email}</b>
                            {u.name && <small>{u.email}</small>}
                            {u.notes && <small>{u.notes}</small>}
                          </span>
                        </th>
                        <td>
                          <form action={setInstitutionAction} className="inl">
                            <input type="hidden" name="id" value={u.id} />
                            <label htmlFor={`inst-${u.id}`} className="sr">Institution von {u.email}</label>
                            <select id={`inst-${u.id}`} name="institution_id" defaultValue={u.institution_id ?? ""}>
                              <option value="">keine</option>
                              {institutions.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}
                            </select>
                            <button className="btn small ghost">Setzen</button>
                          </form>
                        </td>
                        <td>
                          <span className="tags">
                            <span className="tag pool">{u.role === "admin" ? "Admin" : "Lehrperson"}</span>
                            <span className={`tag ${u.active ? "frei" : "priv"}`}>{u.active ? "Aktiv" : u.pending ? "Zahlung offen" : "Gesperrt"}</span>
                          </span>
                          {(u.has_subscription || u.valid_until) && (
                            <small className="cell-note">{[u.has_subscription ? "Abo (Payrexx)" : null, u.valid_until ? `bis ${u.valid_until}` : null].filter(Boolean).join(" · ")}</small>
                          )}
                          <form action={toggleCoachAction} className="inl">
                            <input type="hidden" name="id" value={u.id} />
                            <input type="hidden" name="coach" value={u.coach ? "0" : "1"} />
                            <button className="btn small ghost" title="Zusatzoption KI-Lerncoach" aria-pressed={u.coach}>{u.coach ? "Coach: an" : "Coach: aus"}</button>
                          </form>
                        </td>
                        <td className="soft">
                          {u.has_password ? "M365 + Passwort" : "M365"}
                          <small className="cell-note">Zuletzt {u.last_login_at ?? "–"}{u.last_login_via ? ` · ${u.last_login_via}` : ""}</small>
                        </td>
                        <td>
                          <form action={setPasswordAction} className="inl">
                            <input type="hidden" name="id" value={u.id} />
                            <label htmlFor={`pw-${u.id}`} className="sr">Neues Passwort für {u.email}</label>
                            <input id={`pw-${u.id}`} name="password" placeholder="neues Passwort" minLength={8} autoComplete="off" />
                            <button className="btn small ghost">Setzen</button>
                          </form>
                        </td>
                        <td className="r">
                          <span className="lacts">
                            <form action={toggleActiveAction}>
                              <input type="hidden" name="id" value={u.id} />
                              <input type="hidden" name="active" value={u.active ? "0" : "1"} />
                              <button className="btn small ghost">{u.active ? "Sperren" : "Aktivieren"}</button>
                            </form>
                            <form action={deleteUserAction}>
                              <input type="hidden" name="id" value={u.id} />
                              <button className="btn small ghost del" aria-label={`${u.email} löschen`}>Löschen</button>
                            </form>
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}

      {bereich === "institutionen" && (
        <div className="cols top">
          <section className="box wide" aria-labelledby="h-in">
            <div className="box-head">
              <h2 id="h-in">Institutionen</h2>
              <span className="soft-count">{institutions.length === 1 ? "1 Institution" : `${institutions.length} Institutionen`}</span>
            </div>
            {institutions.length === 0 ? (
              <p className="box-empty">Noch keine Institution angelegt.</p>
            ) : (
              <div className="ltable-wrap">
                <table className="ltable compact">
                  <thead><tr><th scope="col">Name</th><th scope="col">Konten</th><th scope="col">Schullizenz</th><th scope="col">KI nur Schweiz</th><th scope="col" className="r">Aktion</th></tr></thead>
                  <tbody>
                    {institutions.map((i) => (
                      <tr key={i.id}>
                        <th scope="row">
                          <form action={renameInstitutionAction} className="inl grow">
                            <input type="hidden" name="id" value={i.id} />
                            <label htmlFor={`in-${i.id}`} className="sr">Name der Institution</label>
                            <input id={`in-${i.id}`} name="name" defaultValue={i.name} />
                            <button className="btn small ghost">Umbenennen</button>
                          </form>
                        </th>
                        <td>{i.license_seats ? `${i.users} / ${i.license_seats}` : i.users}</td>
                        <td>
                          <details className="lic">
                            <summary>
                              {i.license_until
                                ? `${i.license_plan ?? "Lizenz"} bis ${i.license_until}${i.license_until < heute ? " (abgelaufen)" : ""}`
                                : "keine – einrichten"}
                              {i.domains && <small className="cell-note">{i.domains.split(",").map((d) => "@" + d).join(", ")}</small>}
                            </summary>
                            <form action={setLicenseAction} className="lic-form">
                              <input type="hidden" name="id" value={i.id} />
                              <label htmlFor={`lp-${i.id}`}>Paket</label>
                              <select id={`lp-${i.id}`} name="plan" defaultValue={i.license_plan ?? ""}>
                                <option value="">eigenes</option>
                                {Object.entries(LICENSE_PLANS).map(([p, n]) => <option key={p} value={p}>{p} (bis {n} Lehrpersonen)</option>)}
                              </select>
                              <label htmlFor={`ls-${i.id}`}>Plätze (leer = gemäss Paket)</label>
                              <input id={`ls-${i.id}`} name="seats" type="number" min={1} defaultValue={i.license_seats ?? ""} />
                              <label htmlFor={`lu-${i.id}`}>Gültig bis (leer = keine Lizenz)</label>
                              <input id={`lu-${i.id}`} name="until" type="date" defaultValue={i.license_until ?? ""} />
                              <label htmlFor={`ld-${i.id}`}>Schul-Domains, durch Komma getrennt</label>
                              <input id={`ld-${i.id}`} name="domains" placeholder="z. B. kbz-zug.ch" defaultValue={i.domains ?? ""} />
                              <button className="btn small terra">Lizenz speichern</button>
                            </form>
                            {i.tenant_id && (
                              <form action={resetTenantAction} className="inl">
                                <input type="hidden" name="id" value={i.id} />
                                <small className="cell-note">Microsoft-Tenant gemerkt</small>
                                <button className="btn small ghost">Zurücksetzen</button>
                              </form>
                            )}
                          </details>
                        </td>
                        <td>
                          <form action={swissOnlyAction}>
                            <input type="hidden" name="id" value={i.id} />
                            <input type="hidden" name="on" value={i.swiss_only ? "0" : "1"} />
                            <button className="switch" role="switch" aria-checked={i.swiss_only} aria-label={`KI nur Schweiz für ${i.name}`}><span><i /></span></button>
                          </form>
                        </td>
                        <td className="r">
                          <form action={deleteInstitutionAction}>
                            <input type="hidden" name="id" value={i.id} />
                            <button className="btn small ghost del" aria-label={`${i.name} löschen`}>Löschen</button>
                          </form>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <div className="narrow">
            <form action={createInstitutionAction} className="box pad block newg" aria-labelledby="h-ni">
              <h2 id="h-ni">Neue Institution</h2>
              <div>
                <label htmlFor="ni-name">Name</label>
                <input id="ni-name" name="name" required />
              </div>
              <button className="btn terra">Institution anlegen</button>
              <p className="box-text soft">
                Lehrpersonen derselben Institution können Lernseiten nur untereinander freigeben («Meine Schule»). Wird eine
                Institution gelöscht, bleiben die Konten bestehen; für die Schule freigegebene Seiten sieht dann nur noch die Autorin.
              </p>
              <p className="box-text soft">
                <b>KI nur Schweiz:</b> Konten dieser Institution erzeugen Lernseiten, Bilder und Coach-Antworten nur mit Infomaniak
                (Standort Schweiz). Claude, ChatGPT und das Nachbessern von Bildern (OpenAI) sind dann ausgeblendet und serverseitig gesperrt.
              </p>
              <p className="box-text soft">
                <b>Schullizenz:</b> Wer sich mit Microsoft 365 und einer Adresse der Schul-Domains anmeldet, bekommt automatisch
                einen Zugang bis zum Lizenzende, bis alle Plätze belegt sind. Beim ersten solchen Login merkt sich Lernwege den
                Microsoft-Tenant der Schule; Anmeldungen aus einem anderen Tenant werden danach abgewiesen. Eine Verlängerung
                verlängert alle befristeten Konten der Schule mit. Pakete: Start bis 15, Klein bis 30, Mittel bis 80, Gross bis 150 Lehrpersonen.
                Kontingent mit Schullizenz pro Person und Monat: {LIMITS_SCHULE.infomaniak} Infomaniak (Vorauswahl), {LIMITS_SCHULE.claude} Claude,
                {" "}{LIMITS_SCHULE.openai} ChatGPT.
              </p>
            </form>
          </div>
        </div>
      )}

      {bereich === "nutzung" && (
        <section className="box" aria-labelledby="h-nu">
          <div className="box-head">
            <h2 id="h-nu">Nutzung</h2>
            <span className="soft-count">{total.pages} Seiten</span>
          </div>
          <p className="box-note">
            Mit KI erzeugte Lernseiten pro Person ({total.pages} Seiten, {nf(total.input_tokens)} Eingabe- und{" "}
            {nf(total.output_tokens)} Ausgabe-Tokens). Gelöschte Seiten zählen weiter mit; die Tokens enthalten auch
            misslungene Versuche. Monatskontingent pro Person: {LIMITS.claude} mit Claude, {LIMITS.openai} mit ChatGPT, {LIMITS.infomaniak} mit
            Infomaniak, {LIMIT_BILDER} Bilder (Admins ohne Limit; Abos von vor der Umstellung im Dezember 2026: {LIMITS_ALT.claude} mit Claude). «Monat» zeigt den Verbrauch im Kontingent, eine Nachbesserung zählt 0.2;
            «Seiten» und «Total» zählen nur neu erzeugte Seiten.
          </p>
          <div className="ltable-wrap">
            <table className="ltable">
              <thead>
                <tr><th scope="col">Konto</th><th scope="col">Institution</th><th scope="col" className="r">Seiten</th><th scope="col">Monat C / G / I</th><th scope="col">Total C / G / I</th><th scope="col">Bilder Monat / Total</th><th scope="col" className="r">Tokens ein</th><th scope="col" className="r">Tokens aus</th><th scope="col">Letzte Seite</th></tr>
              </thead>
              <tbody>
                {usage.map((u) => (
                  <tr key={u.email}>
                    <th scope="row"><span className="ltitle"><b>{u.name || u.email}</b>{u.name && <small>{u.email}</small>}</span></th>
                    <td className="soft">{u.institution ?? "–"}</td>
                    <td className="r">{u.pages}</td>
                    <td className="nowrap">{u.claude_month} / {u.openai_month} / {u.infomaniak_month}</td>
                    <td className="nowrap">{u.claude} / {u.openai} / {u.infomaniak}</td>
                    <td className="nowrap">{u.bilder_month} / {u.bilder}</td>
                    <td className="r nowrap">{nf(u.input_tokens)}</td>
                    <td className="r nowrap">{nf(u.output_tokens)}</td>
                    <td className="soft nowrap">{u.last_page ?? "–"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="box-note foot">C = Claude, G = ChatGPT, I = Infomaniak</p>
        </section>
      )}
    </AppShell>
  );
}
