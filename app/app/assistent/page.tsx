import Link from "next/link";
import { auth } from "@/auth";
import { AUFBEWAHRUNG_TAGE, assistentQuotaFor, getGespraech, listGespraeche } from "@/lib/assistent";
import { BOTS, botVon } from "@/lib/assistenten";
import AppShell from "../../AppShell";
import { loescheAlleAction, loescheGespraechAction } from "./actions";
import Chat from "./Chat";
import Loeschen from "./Loeschen";

export const dynamic = "force-dynamic";

/** Ohne Angaben: Auswahl und letzte Gespräche; ?bot=<id>: neues Gespräch; ?g=<id>: gespeichertes Gespräch. */
export default async function AssistentPage({ searchParams }: { searchParams: Promise<{ bot?: string; g?: string }> }) {
  const session = await auth();
  const userId = Number(session!.user.id);
  const { bot: botParam, g } = await searchParams;
  const gespraech = g && /^\d+$/.test(g) ? await getGespraech(Number(g), userId) : null;
  const bot = botVon(gespraech ? gespraech.bot : botParam);

  if (bot) {
    const quota = await assistentQuotaFor(userId, session!.user.role === "admin");
    return (
      <AppShell active="assistent">
        <header className="page-head as-oben">
          <div>
            <h1>Assistent</h1>
            <p>Hier klärst du deine Idee im Gespräch. Die fertige Seite für die Lernenden entsteht danach unter «Neue Seite».</p>
          </div>
          <div className="as-kopf">
            {gespraech && <Loeschen action={loescheGespraechAction} id={gespraech.id} text="Gespräch löschen" was="Dieses Gespräch löschen" />}
            <Link className="btn ghost" href="/app/assistent">Neues Gespräch</Link>
          </div>
        </header>
        <Chat bot={bot} gespraech={gespraech?.id ?? null} verlauf={gespraech?.nachrichten ?? []} entwurfAlt={gespraech?.entwurf ?? null} aufgebraucht={quota.limit !== null && quota.used >= quota.limit} />
      </AppShell>
    );
  }

  const liste = await listGespraeche(userId);
  return (
    <AppShell active="assistent">
      <header className="page-head">
        <div>
          <h1>Assistent</h1>
          <p>Hier klärst du deine Idee im Gespräch. Die fertige Seite für die Lernenden entsteht danach unter «Neue Seite».</p>
        </div>
      </header>
      {g && <div className="msg err" role="status">Dieses Gespräch gibt es nicht mehr. Gespräche werden {AUFBEWAHRUNG_TAGE} Tage nach der letzten Nachricht gelöscht.</div>}

      <section aria-labelledby="h-wo">
        <h2 id="h-wo" className="sec-title">Wobei brauchst du Unterstützung?</h2>
        <div className="as-tiles">
          {BOTS.map((b) => <Link key={b.id} className="type" href={`/app/assistent?bot=${b.id}`}><b>{b.name}</b><span>{b.note}</span></Link>)}
        </div>
      </section>

      <section className="box as-liste" aria-labelledby="h-le">
        <div className="box-head">
          <h2 id="h-le">Letzte Gespräche</h2>
          {liste.length > 1 && <Loeschen action={loescheAlleAction} text="Alle löschen" was="Alle Gespräche löschen" />}
        </div>
        {liste.length === 0 ? (
          <p className="box-empty">Noch kein Gespräch. Wähl oben einen Assistenten.</p>
        ) : (
          <ul>
            {liste.map((x) => (
              <li key={x.id}>
                <Link className="lrow-main" href={`/app/assistent?g=${x.id}`}><b>{x.titel}</b><small>{botVon(x.bot)?.name ?? "Assistent"} · {x.datum}</small></Link>
                <Loeschen action={loescheGespraechAction} id={x.id} was={`«${x.titel}» löschen`} />
              </li>
            ))}
          </ul>
        )}
        <p className="as-fuss">Nur du siehst deine Gespräche. Sie werden {AUFBEWAHRUNG_TAGE} Tage nach der letzten Nachricht gelöscht.</p>
      </section>
    </AppShell>
  );
}
