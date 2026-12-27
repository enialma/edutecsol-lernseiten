import Link from "next/link";
import { auth } from "@/auth";
import { AUFBEWAHRUNG_TAGE, assistentQuotaFor, getGespraech, listGespraeche } from "@/lib/assistent";
import { BOTS, botVon } from "@/lib/assistenten";
import AppShell from "../../AppShell";
import { loescheAlleAction, loescheGespraechAction } from "./actions";
import BotIcon from "./BotIcon";
import Chat from "./Chat";
import Einstieg from "./Einstieg";
import Loeschen from "./Loeschen";

export const dynamic = "force-dynamic";

/** Ohne Angaben: Auswahl mit Eingabefeld und letzte Gespräche; ?bot=<id>: dieser Assistent ist vorgewählt; ?g=<id>: gespeichertes Gespräch. */
export default async function AssistentPage({ searchParams }: { searchParams: Promise<{ bot?: string; g?: string; gekuerzt?: string }> }) {
  const session = await auth();
  const userId = Number(session!.user.id);
  const { bot: botParam, g, gekuerzt } = await searchParams;
  const gespraech = g && /^\d+$/.test(g) ? await getGespraech(Number(g), userId) : null;
  const bot = gespraech ? botVon(gespraech.bot) : null;
  const quota = await assistentQuotaFor(userId, session!.user.role === "admin");
  const aufgebraucht = quota.limit !== null && quota.used >= quota.limit;

  if (gespraech && bot) {
    return (
      <AppShell active="assistent">
        <header className="page-head as-oben">
          <div>
            <h1>{gespraech.titel}</h1>
            <p>{bot.name} · KI: Infomaniak, Schweiz</p>
          </div>
          <div className="as-kopf">
            <Loeschen action={loescheGespraechAction} id={gespraech.id} text="Gespräch löschen" was="Dieses Gespräch löschen" />
            <Link className="btn ghost" href={`/app/assistent?bot=${bot.id}`}>Neues Gespräch</Link>
          </div>
        </header>
        <Chat key={gespraech.id} bot={bot} gespraech={gespraech.id} verlauf={gespraech.nachrichten} entwurfAlt={gespraech.entwurf} aufgebraucht={aufgebraucht} abgebrochen={gekuerzt === "1" && gespraech.nachrichten.length === 2} />
      </AppShell>
    );
  }

  const liste = await listGespraeche(userId);
  return (
    <AppShell active="assistent">
      {g && <div className="msg err" role="status">Dieses Gespräch gibt es nicht mehr. Gespräche werden {AUFBEWAHRUNG_TAGE} Tage nach der letzten Nachricht gelöscht.</div>}

      <Einstieg key={botParam ?? ""} initialBot={botVon(botParam)?.id ?? BOTS[0].id} aufgebraucht={aufgebraucht} />

      <div className="as-unten">
      <section className="box as-liste" aria-labelledby="h-le">
        <div className="box-head">
          <h2 id="h-le">Letzte Gespräche</h2>
          {liste.length > 1 && <Loeschen action={loescheAlleAction} text="Alle löschen" was="Alle Gespräche löschen" />}
        </div>
        {liste.length === 0 ? (
          <p className="box-empty">Noch kein Gespräch. Schreib oben deine erste Nachricht.</p>
        ) : (
          <ul>
            {liste.map((x) => (
              <li key={x.id}>
                {botVon(x.bot) && <BotIcon id={botVon(x.bot)!.id} />}
                <Link className="lrow-main" href={`/app/assistent?g=${x.id}`}><b>{x.titel}</b><small>{botVon(x.bot)?.name ?? "Assistent"} · {x.datum}</small></Link>
                <Loeschen action={loescheGespraechAction} id={x.id} was={`«${x.titel}» löschen`} />
              </li>
            ))}
          </ul>
        )}
        <p className="as-fuss">Nur du siehst deine Gespräche. Sie werden {AUFBEWAHRUNG_TAGE} Tage nach der letzten Nachricht gelöscht.</p>
      </section>
      <section className="as-weg" aria-labelledby="h-weg">
        <h2 id="h-weg">Vom Gespräch zur Lernseite</h2>
        <ol>
          <li>Idee im Gespräch klären</li>
          <li>Auf «Daraus eine Lernseite machen» klicken</li>
          <li>Entwurf prüfen, Design wählen, erzeugen</li>
        </ol>
        <p>Geht bei allen Assistenten ausser beim Elternbrief.</p>
      </section>
      </div>
    </AppShell>
  );
}
