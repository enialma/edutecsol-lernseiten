// Öffentliche Versionsliste (Daten in lib/updates.ts). Admin-Punkte sieht nur, wer als Admin angemeldet ist.
import { auth } from "@/auth";
import { updatesFuer, type UpdateArt } from "@/lib/updates";
import Topbar from "../Topbar";
import Footer from "../Footer";

export const metadata = { title: "Updates – Lernwege EDUTECSOL" };
// Je nach Anmeldung (Admin oder nicht) andere Einträge
export const dynamic = "force-dynamic";

const ART: Record<UpdateArt, string> = { neu: "Neu", besser: "Besser", fix: "Fix" };

export default async function UpdatesPage() {
  const session = await auth();
  const isAdmin = session?.user?.role === "admin";
  const updates = updatesFuer(isAdmin);
  return (
    <>
      <Topbar />
      <main>
        <div className="wrap legal" style={{ maxWidth: 820 }}>
          <p className="kicker">Versionen</p>
          <h1>Updates und Neuerungen</h1>
          <p className="lead">Alle Änderungen an Lernwege, neueste Version zuerst. Bis zur Version 1.0 ist die Plattform noch im Aufbau.</p>
          {isAdmin && <p className="upd-admin-note">Du bist als Admin angemeldet und siehst auch die Einträge mit «Admin», die anderen nicht angezeigt werden.</p>}

          <div className="upd-list">
            {updates.map((u, i) => (
              <section key={u.version} className="upd" aria-labelledby={`v-${u.version}`}>
                <div className="upd-head">
                  <h2 id={`v-${u.version}`}><span className="upd-v">v{u.version}</span> {u.titel}</h2>
                  <span className="upd-date">{u.von.replace(/\d{4}$/, "")}–{u.bis}{i === 0 ? " · aktuell" : ""}</span>
                </div>
                <ul>
                  {u.punkte.map((p, j) => (
                    <li key={j}>
                      <span className={`upd-art ${p.art}`}>{ART[p.art]}</span>
                      {p.admin && <span className="upd-art admin">Admin</span>}
                      <span className="upd-text">{p.text}</span>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>

          <p className="upd-feedback">
            Wunsch oder Fehler gefunden? Schreib uns an <a href="mailto:info@edutecsol.ch">info@edutecsol.ch</a>.
          </p>
        </div>
      </main>
      <Footer />
    </>
  );
}
