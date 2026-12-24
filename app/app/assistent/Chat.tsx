"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { MAX_NACHRICHTEN, MAX_ZEICHEN, type Bot } from "@/lib/assistenten";

type Msg = { role: "user" | "assistant"; content: string };

function Kopieren({ text }: { text: string }) {
  const [stand, setStand] = useState<"" | "ok" | "fehler">("");
  async function copy() {
    try { await navigator.clipboard.writeText(text); setStand("ok"); } catch { setStand("fehler"); }
    setTimeout(() => setStand(""), 2000);
  }
  return <button type="button" className="btn ghost" onClick={copy} aria-live="polite">{stand === "ok" ? "Kopiert" : stand === "fehler" ? "Kopieren nicht möglich" : "Kopieren"}</button>;
}

export default function Chat({ bot, gespraech, verlauf, aufgebraucht }: { bot: Bot; gespraech: number | null; verlauf: Msg[]; aufgebraucht: boolean }) {
  const router = useRouter();
  const [id, setId] = useState(gespraech);
  const [msgs, setMsgs] = useState<Msg[]>(verlauf);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [gekuerzt, setGekuerzt] = useState(false);
  const [rest, setRest] = useState<number | null>(aufgebraucht ? 0 : null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const letzteRef = useRef<HTMLDivElement>(null);
  const neu = useRef(false);

  // Nach dem Senden zur neuen Nachricht bzw. zum Anfang der Antwort; beim Öffnen eines alten Gesprächs nicht springen
  useEffect(() => {
    if (!neu.current) return;
    const ruhig = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    letzteRef.current?.scrollIntoView({ block: "nearest", behavior: ruhig ? "auto" : "smooth" });
  }, [msgs]);

  // Neues Gespräch: erst neu laden, wenn die Adresse ?g=<id> übernommen ist, sonst geht das Neuladen verloren
  const adresse = useSearchParams().get("g");
  useEffect(() => {
    if (neu.current && adresse) router.refresh();
  }, [adresse, router]);

  const letzte = msgs[msgs.length - 1];
  const antwort = letzte?.role === "assistant" ? letzte.content : null;
  const voll = msgs.length + 2 > MAX_NACHRICHTEN && !busy;
  const leer = rest === 0 && !busy;
  const gesperrt = voll || leer;
  const zuLang = input.trim().length > MAX_ZEICHEN;

  /** entwurf: Text stammt aus dem Eingabefeld und kommt bei einem Fehler dorthin zurück. */
  async function send(roh: string, entwurf: boolean) {
    const text = roh.trim();
    if (!text || busy || gesperrt || text.length > MAX_ZEICHEN) return;
    const vorher = msgs;
    neu.current = true;
    setError(null);
    setGekuerzt(false);
    setMsgs([...vorher, { role: "user", content: text }]);
    if (entwurf) setInput("");
    setBusy(true);
    try {
      const res = await fetch("/api/assistent", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ bot: bot.id, gespraech: id, text }),
      });
      const j = (await res.json().catch(() => null)) as { gespraech?: number; antwort?: string; gekuerzt?: boolean; rest?: number | null; error?: string } | null;
      if (!res.ok || !j?.antwort || !j.gespraech) throw new Error(j?.error || "Keine Antwort erhalten. Versuch es nochmals.");
      setMsgs([...vorher, { role: "user", content: text }, { role: "assistant", content: j.antwort }]);
      setGekuerzt(!!j.gekuerzt);
      setRest(j.rest ?? null);
      if (!id) {
        setId(j.gespraech);
        // Neu laden und «Zurück» führen zum gespeicherten Gespräch
        window.history.replaceState(null, "", `/app/assistent?g=${j.gespraech}`);
      } else {
        router.refresh(); // Kontingent in der Seitenleiste
      }
    } catch (e) {
      setMsgs(vorher);
      if (entwurf) setInput(text);
      setError(e instanceof TypeError ? "Keine Verbindung. Prüfe dein Internet und versuch es nochmals." : e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
      // Auf dem Handy nicht fokussieren, sonst verdeckt die Tastatur die Antwort
      if (window.matchMedia("(pointer: fine)").matches) inputRef.current?.focus({ preventScroll: true });
    }
  }

  return (
    <section className="box as-chat" aria-label="Gespräch">
      <div className="as-head">
        <h2>{bot.name}</h2>
        <span>KI: Infomaniak, Schweiz</span>
      </div>

      <div className="as-log" role="log" aria-label="Nachrichten" aria-busy={busy}>
        {msgs.length === 0 && <p className="as-start">{bot.start}</p>}
        {msgs.map((m, i) => (
          <div key={i} className={`as-msg ${m.role === "user" ? "ich" : "bot"}`} ref={i === msgs.length - 1 ? letzteRef : undefined}>
            <div className="as-wer">{m.role === "user" ? "Du" : "Assistent"}</div>
            <div className="as-text">{m.content}</div>
          </div>
        ))}
        {busy && <p className="as-warten">Der Assistent schreibt … Das kann bis zu einer Minute dauern.</p>}
        {gekuerzt && <p className="as-warten">Die Antwort war zu lang und bricht ab. Schreib «weiter», um den Rest zu erhalten.</p>}
        {antwort && id && (
          <div className="as-acts">
            <Kopieren text={antwort} />
            <a className="btn ghost" href={`/app/assistent/${id}/docx`} download>Als Word</a>
          </div>
        )}
      </div>

      <form className="as-form" onSubmit={(e) => { e.preventDefault(); send(input, true); }}>
        {error && <div className="msg err" role="alert">{error}</div>}
        {voll && <div className="msg err" role="status">Dieses Gespräch ist voll ({MAX_NACHRICHTEN} Nachrichten). Beginne oben ein neues.</div>}
        {!voll && leer && <div className="msg err" role="status">Du hast deine Nachrichten für diesen Monat gebraucht. Am Monatsersten geht es weiter.</div>}
        {antwort && !gesperrt && (
          <div className="as-chips" role="group" aria-label="Vorschläge">
            {bot.chips.map((c) => <button type="button" key={c} onClick={() => send(c, false)} disabled={busy}>{c}</button>)}
          </div>
        )}
        <label htmlFor="as-input">Deine Nachricht</label>
        <div className="as-row">
          <textarea id="as-input" ref={inputRef} rows={2} value={input} placeholder={msgs.length ? "z. B. Mit einem Beispiel aus der Pflege" : bot.placeholder} disabled={gesperrt}
            aria-describedby="as-note" aria-invalid={zuLang || undefined}
            onChange={(e) => setInput(e.target.value)}
            // Am Computer sendet Enter (Umschalt+Enter = neue Zeile), am Handy macht Enter eine neue Zeile
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing && window.matchMedia("(pointer: fine)").matches) { e.preventDefault(); send(input, true); }
            }} />
          <button className="btn" disabled={busy || gesperrt || zuLang || !input.trim()}>Senden</button>
        </div>
        {input.trim().length > MAX_ZEICHEN * 0.8 && <p className={`as-note${zuLang ? " zu" : ""}`} role="status">{input.trim().length} von höchstens {MAX_ZEICHEN} Zeichen</p>}
        <p className="as-note" id="as-note">Bitte keine Namen oder Personendaten von Lernenden eingeben. Antworten vor dem Einsatz prüfen.</p>
      </form>
    </section>
  );
}
