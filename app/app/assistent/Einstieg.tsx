"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { BOTS, MAX_ZEICHEN, type BotId } from "@/lib/assistenten";
import BotIcon from "./BotIcon";

/** Assistenten wählen und gleich die erste Nachricht senden; danach öffnet sich das gespeicherte Gespräch. */
export default function Einstieg({ initialBot, aufgebraucht }: { initialBot: BotId; aufgebraucht: boolean }) {
  const router = useRouter();
  const [botId, setBotId] = useState<BotId>(initialBot);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const feldRef = useRef<HTMLTextAreaElement>(null);
  // Wer die Seite während der Antwort verlässt, wird nicht zurückgeholt (die Antwort liegt unter «Letzte Gespräche»)
  const da = useRef(true);
  useEffect(() => {
    da.current = true;
    return () => { da.current = false; };
  }, []);

  // Sofort wirksame Sperre: ein schneller Doppelklick käme sonst vor dem nächsten Neuzeichnen durch und zählte doppelt
  const sendet = useRef(false);
  const bot = BOTS.find((b) => b.id === botId) ?? BOTS[0];
  const laenge = text.trim().length;
  const zuLang = laenge > MAX_ZEICHEN;

  async function send() {
    const t = text.trim();
    if (!t || sendet.current || busy || aufgebraucht || zuLang) return;
    sendet.current = true;
    setError(null);
    setBusy(true);
    try {
      const res = await fetch("/api/assistent", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ bot: bot.id, gespraech: null, text: t }),
      });
      const j = (await res.json().catch(() => null)) as { gespraech?: number; antwort?: string; gekuerzt?: boolean; error?: string } | null;
      if (!res.ok || !j?.antwort || !j.gespraech) throw new Error(j?.error || "Keine Antwort erhalten. Versuch es nochmals.");
      // busy bleibt an, bis das Gespräch offen ist, sonst liesse sich dieselbe Nachricht nochmals senden
      if (da.current) router.push(`/app/assistent?g=${j.gespraech}${j.gekuerzt ? "&gekuerzt=1" : ""}`);
    } catch (e) {
      setError(e instanceof TypeError ? "Keine Verbindung. Prüfe dein Internet und versuch es nochmals." : e instanceof Error ? e.message : String(e));
      setBusy(false);
      sendet.current = false;
    }
  }

  function idee(t: string) {
    setText(t);
    const f = feldRef.current;
    if (f) requestAnimationFrame(() => { f.focus(); f.setSelectionRange(t.length, t.length); });
  }

  return (
    <section className="as-einstieg" aria-labelledby="h-as">
      <h1 id="h-as">Wobei brauchst du Unterstützung?</h1>
      <p>Wähle aus und schreib gleich los.</p>
      <div className="as-wahl" role="group" aria-label="Assistent wählen">
        {BOTS.map((b) => (
          <button type="button" key={b.id} aria-pressed={b.id === bot.id} onClick={() => setBotId(b.id)} disabled={busy}>
            <BotIcon id={b.id} />
            <span><b>{b.name}</b><small>{b.note}</small></span>
          </button>
        ))}
      </div>
      <form className="as-feld" onSubmit={(e) => { e.preventDefault(); send(); }}>
        <label htmlFor="as-input">{bot.name}</label>
        <p id="as-start">{bot.start}</p>
        <div className="as-row">
          <textarea id="as-input" ref={feldRef} rows={3} value={text} placeholder={bot.placeholder} disabled={aufgebraucht} readOnly={busy}
            aria-describedby="as-start as-note" aria-invalid={zuLang || undefined} onChange={(e) => setText(e.target.value)}
            // Am Computer sendet Enter (Umschalt+Enter = neue Zeile), am Handy macht Enter eine neue Zeile
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing && window.matchMedia("(pointer: fine)").matches) { e.preventDefault(); send(); }
            }} />
          <button className="btn terra" disabled={busy || aufgebraucht || zuLang || !laenge}>Senden</button>
        </div>
        {busy && <p className="as-warten" role="status">Der Assistent schreibt … Das kann bis zu einer Minute dauern.</p>}
        {error && <div className="msg err" role="alert">{error}</div>}
        {aufgebraucht && <div className="msg err" role="status">Du hast deine Nachrichten für diesen Monat gebraucht. Am Monatsersten geht es weiter.</div>}
        {laenge > MAX_ZEICHEN * 0.8 && <p className={`as-note${zuLang ? " zu" : ""}`} role="status">{laenge} von höchstens {MAX_ZEICHEN} Zeichen</p>}
        {!busy && !aufgebraucht && (
          <div className="as-chips" role="group" aria-label="Beispiele zum Ausprobieren">
            <span>Zum Ausprobieren:</span>
            {bot.ideen.map((i) => <button type="button" key={i.name} onClick={() => idee(i.text)}>{i.name}</button>)}
          </div>
        )}
        <p className="as-note" id="as-note">Bitte keine Namen oder Personendaten von Lernenden eingeben. KI: Infomaniak, Schweiz.</p>
      </form>
    </section>
  );
}
