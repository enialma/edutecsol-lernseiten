"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { MAX_NACHRICHTEN, MAX_ZEICHEN, type Bot } from "@/lib/assistenten";
import BotIcon from "./BotIcon";
import { ENTWURF_ZUGAENGE, type Entwurf } from "@/lib/entwurf";

type Msg = { role: "user" | "assistant"; content: string };

function Kopieren({ text }: { text: string }) {
  const [stand, setStand] = useState<"" | "ok" | "fehler">("");
  async function copy() {
    try { await navigator.clipboard.writeText(text); setStand("ok"); } catch { setStand("fehler"); }
    setTimeout(() => setStand(""), 2000);
  }
  return <button type="button" className="btn ghost" onClick={copy} aria-live="polite">{stand === "ok" ? "Kopiert" : stand === "fehler" ? "Kopieren nicht möglich" : "Kopieren"}</button>;
}

export default function Chat({ bot, gespraech, verlauf, entwurfAlt, aufgebraucht, abgebrochen = false }: { bot: Bot; gespraech: number | null; verlauf: Msg[]; entwurfAlt: Entwurf | null; aufgebraucht: boolean; abgebrochen?: boolean }) {
  const router = useRouter();
  const [id, setId] = useState(gespraech);
  const [msgs, setMsgs] = useState<Msg[]>(verlauf);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [gekuerzt, setGekuerzt] = useState(abgebrochen);
  const [rest, setRest] = useState<number | null>(aufgebraucht ? 0 : null);
  const [entwurf, setEntwurf] = useState(entwurfAlt);
  const [offen, setOffen] = useState(!!entwurfAlt);
  const [entwirft, setEntwirft] = useState(false);
  const [entwurfFehler, setEntwurfFehler] = useState<string | null>(null);
  const panelRef = useRef<HTMLHeadingElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const letzteRef = useRef<HTMLDivElement>(null);
  const neu = useRef(false);
  // Sofort wirksame Sperre: ein schneller Doppelklick käme sonst vor dem nächsten Neuzeichnen durch und zählte doppelt
  const sendet = useRef(false);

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
    if (!text || sendet.current || busy || entwirft || gesperrt || text.length > MAX_ZEICHEN) return;
    sendet.current = true;
    const vorher = msgs;
    neu.current = true;
    setError(null);
    setEntwurfFehler(null);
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
      // Der Server verwirft den Entwurf, sobald das Gespräch weitergeht
      setEntwurf(null);
      setOffen(false);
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
      sendet.current = false;
      // Auf dem Handy nicht fokussieren, sonst verdeckt die Tastatur die Antwort
      if (window.matchMedia("(pointer: fine)").matches) inputRef.current?.focus({ preventScroll: true });
    }
  }

  // Offener Entwurf: hinscrollen und vorlesen lassen (auf dem Handy liegt er unter dem Gespräch)
  const zeigen = useRef(false);
  useEffect(() => {
    if (!offen || !zeigen.current) return;
    zeigen.current = false;
    panelRef.current?.focus({ preventScroll: true });
    const ruhig = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    panelRef.current?.scrollIntoView({ block: "nearest", behavior: ruhig ? "auto" : "smooth" });
  }, [offen]);

  /** Entwurf ableiten lassen (eine Nachricht) oder den vorhandenen wieder zeigen. */
  async function entwerfen() {
    if (!id || sendet.current || busy || entwirft) return;
    zeigen.current = true;
    if (entwurf) { setOffen(true); return; }
    sendet.current = true;
    setEntwurfFehler(null);
    setEntwirft(true);
    try {
      const res = await fetch("/api/assistent/entwurf", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ gespraech: id }),
      });
      const j = (await res.json().catch(() => null)) as { entwurf?: Entwurf; rest?: number | null; error?: string } | null;
      if (!res.ok || !j?.entwurf) throw new Error(j?.error || "Der Entwurf hat nicht geklappt. Versuch es nochmals.");
      setEntwurf(j.entwurf);
      setOffen(true);
      if (j.rest !== undefined) setRest(j.rest);
      router.refresh(); // Kontingent in der Seitenleiste
    } catch (e) {
      setEntwurfFehler(e instanceof TypeError ? "Keine Verbindung. Prüfe dein Internet und versuch es nochmals." : e instanceof Error ? e.message : String(e));
    } finally {
      setEntwirft(false);
      sendet.current = false;
    }
  }

  return (
    <div className="as-zwei">
    <section className="box as-chat" aria-label="Gespräch">
      <div className="as-log" role="log" aria-label="Nachrichten" aria-busy={busy}>
        {msgs.length === 0 && <p className="as-start">{bot.start}</p>}
        {msgs.map((m, i) => (
          <div key={i} className={`as-msg ${m.role === "user" ? "ich" : "bot"}`} ref={i === msgs.length - 1 ? letzteRef : undefined}>
            {m.role === "assistant" && <span className="as-bild"><BotIcon id={bot.id} /></span>}
            <div className="as-wer sr-only">{m.role === "user" ? "Du" : "Assistent"}</div>
            <div className="as-text">{m.content}</div>
          </div>
        ))}
        {busy && <p className="as-warten">Der Assistent schreibt … Das kann bis zu einer Minute dauern.</p>}
        {gekuerzt && <p className="as-warten">Die Antwort war zu lang und bricht ab. Schreib «weiter», um den Rest zu erhalten.</p>}
        {antwort && id && (
          <div className="as-acts">
            {bot.lernseite && !offen && (entwurf || !leer) && (
              <button type="button" className="btn terra" onClick={entwerfen} disabled={busy || entwirft}>{entwurf ? "Entwurf anzeigen" : "Daraus eine Lernseite machen"}</button>
            )}
            <Kopieren text={antwort} />
            <a className="btn ghost" href={`/app/assistent/${id}/docx`} download>Als Word</a>
          </div>
        )}
        {entwirft && <p className="as-warten" role="status">Der Entwurf entsteht … Das kann bis zu einer Minute dauern.</p>}
        {entwurfFehler && <div className="msg err" role="alert">{entwurfFehler}</div>}
      </div>

      <form className="as-form" onSubmit={(e) => { e.preventDefault(); send(input, true); }}>
        {error && <div className="msg err" role="alert">{error}</div>}
        {voll && <div className="msg err" role="status">Dieses Gespräch ist voll ({MAX_NACHRICHTEN} Nachrichten). Beginne oben ein neues.</div>}
        {!voll && leer && <div className="msg err" role="status">Du hast deine Nachrichten für diesen Monat gebraucht. Am Monatsersten geht es weiter.</div>}
        {antwort && !gesperrt && (
          <div className="as-chips" role="group" aria-label="Vorschläge">
            {bot.chips.map((c) => <button type="button" key={c} onClick={() => send(c, false)} disabled={busy || entwirft}>{c}</button>)}
          </div>
        )}
        <label htmlFor="as-input">Deine Nachricht</label>
        <div className="as-row">
          <textarea id="as-input" ref={inputRef} rows={2} value={input} placeholder={msgs.length ? bot.weiter : bot.placeholder} disabled={gesperrt}
            aria-describedby="as-note" aria-invalid={zuLang || undefined}
            onChange={(e) => setInput(e.target.value)}
            // Am Computer sendet Enter (Umschalt+Enter = neue Zeile), am Handy macht Enter eine neue Zeile
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing && window.matchMedia("(pointer: fine)").matches) { e.preventDefault(); send(input, true); }
            }} />
          <button className="btn" disabled={busy || entwirft || gesperrt || zuLang || !input.trim()}>Senden</button>
        </div>
        {input.trim().length > MAX_ZEICHEN * 0.8 && <p className={`as-note${zuLang ? " zu" : ""}`} role="status">{input.trim().length} von höchstens {MAX_ZEICHEN} Zeichen</p>}
        <p className="as-note" id="as-note">Bitte keine Namen oder Personendaten von Lernenden eingeben. Antworten vor dem Einsatz prüfen.</p>
      </form>
    </section>
    {offen && entwurf && id && (
      <section className="share as-entwurf" aria-labelledby="as-h-entwurf">
        <div className="between">
          <h2 id="as-h-entwurf" ref={panelRef} tabIndex={-1}>Entwurf der Lernseite</h2>
          <button type="button" className="as-zu" aria-label="Entwurf schliessen" onClick={() => setOffen(false)}>×</button>
        </div>
        <div>
          <p className="share-note">Kernaufgabe</p>
          <p className="as-kern">{entwurf.kern}</p>
        </div>
        <ul>
          {ENTWURF_ZUGAENGE.map((z) => (
            <li key={z.k}><span aria-hidden="true">{z.buchstabe}</span><div><b>{z.name}</b><p>{entwurf[z.k]}</p></div></li>
          ))}
        </ul>
        <Link className="btn terra cta block" href={`/app/erzeugen?entwurf=${id}`}>Weiter zu den Einstellungen</Link>
        <p className="share-note">Der Entwurf kostet noch keine Seite. Erst das Erzeugen zählt zum Kontingent.</p>
      </section>
    )}
    </div>
  );
}
