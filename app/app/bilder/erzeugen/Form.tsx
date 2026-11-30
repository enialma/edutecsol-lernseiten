"use client";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AUSSCHLUESSE, BASE, BILDARTEN, BILDART_IDS, EINSATZ_LABELS, FORMATE, PERSPEKTIVEN, TASKS, aufNeu, buildPrompt, decodeState, istBildArt, mitArt, presetState, svgAuftrag,
  type BildArt, type BildState, type Einsatz,
} from "@/lib/bildprompt";
import AuftragLauf from "../../AuftragLauf";

/** Laufender Bild-Auftrag, letzte Bild-Erzeugung (Ergebnis) und Vorlage aus einem fehlgeschlagenen Versuch (?von=<id>). */
type Lauf = { id: number; titel: string; fortschritt: number; sekunden: number };
type Letzte = { id: number; status: string; titel: string; fehler: string | null; ergebnis_id: number | null };
type Vorlage = { id: number; state: BildState; quality: "medium" | "high"; provider: string; fehler: string | null };
type ProviderOpt = { id: string; label: string; model: string };
type Preset = { id: string; label: string };
type Quota = { used: number; limit: number | null };

type FieldProps = {
  k: keyof BildState; label: string; hint?: string; rows?: number; ph?: string;
  s: BildState; set: (k: keyof BildState, v: never) => void; busy: boolean;
};

function Field({ k, label, hint, rows, ph, s, set, busy }: FieldProps) {
  const id = `b-${String(k)}`;
  return (
    <div>
      <label htmlFor={id}>{label}{hint && <span className="hint"> {hint}</span>}</label>
      {rows ? (
        <textarea id={id} rows={rows} value={s[k] as string} onChange={(e) => set(k, e.target.value as never)} disabled={busy} placeholder={ph} />
      ) : (
        <input id={id} value={s[k] as string} onChange={(e) => set(k, e.target.value as never)} disabled={busy} placeholder={ph} />
      )}
    </div>
  );
}

/**
 * Das Bild entsteht im Hintergrund: Nach dem Klick bleibt man hier und sieht den Stand; ist es fertig, geht es zur Bildseite.
 * Bei Fehler oder Abbruch bleiben alle Angaben stehen. vorlage: Angaben eines fehlgeschlagenen Versuchs (nur beim ersten Anzeigen).
 */
export default function Form({ providers, presets, quota, initial, laeuft, letzte, vorlage }: {
  providers: ProviderOpt[]; presets: Preset[]; quota: Quota; initial: string | null; laeuft: Lauf | null; letzte: Letzte | null; vorlage: Vorlage | null;
}) {
  const router = useRouter();
  // Neues, kürzeres Rezept; alte Rezepte (Vorlage, «Rezept anpassen», Teilen-Link) werden mit aufNeu übernommen
  // Ohne Bilddienst (z. B. lokal) bleibt nur die exakte Zeichnung, die die Text-KI erstellt
  const nurSvg = providers.length === 0;
  const leer = () => mitArt({ ...BASE }, nurSvg ? "mathe_svg" : "sachlich");
  const [s, setS] = useState<BildState>(() => {
    const alt = vorlage?.state ?? (initial ? decodeState(initial) : null);
    const s0 = alt ? aufNeu(alt) : leer();
    return nurSvg && !(istBildArt(s0.art) && BILDARTEN[s0.art].svg) ? mitArt(s0, "mathe_svg") : s0;
  });
  const [provider, setProvider] = useState(vorlage && providers.some((p) => p.id === vorlage.provider) ? vorlage.provider : providers[0]?.id ?? "");
  const [quality, setQuality] = useState<"medium" | "high">(vorlage?.quality ?? "medium");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Fehlgeschlagener Versuch, aus dem diese Angaben stammen (wird beim nächsten Erzeugen ersetzt)
  const [vonId, setVonId] = useState<number | null>(vorlage?.id ?? null);
  // Hier gestarteter Auftrag; beobachtet = dessen Ergebnis wird angezeigt; beendet = schon fertig gemeldete
  const [start, setStart] = useState<{ id: number; titel: string } | null>(null);
  const [beobachtet, setBeobachtet] = useState<number | null>(laeuft?.id ?? null);
  const [beendet, setBeendet] = useState<number[]>([]);
  const set = <K extends keyof BildState>(k: K, v: BildState[K]) => setS((p) => ({ ...p, [k]: v }));
  const art = istBildArt(s.art) ? BILDARTEN[s.art] : null;
  const toggleX = (x: string) => set("x", s.x.includes(x) ? s.x.filter((v) => v !== x) : [...s.x, x]);

  // Teilen-Link des kostenlosen Generators (#r=…) ebenfalls annehmen
  useEffect(() => {
    const m = location.hash.match(/^#r=(.+)$/);
    if (m) { const d = decodeState(m[1]); if (d) setS(aufNeu(d)); }
  }, []);

  const svgArt = istBildArt(s.art) && !!BILDARTEN[s.art].svg;
  const prompt = useMemo(() => (svgArt ? svgAuftrag(s) : buildPrompt(s)), [s, svgArt]);
  const exhausted = quota.limit !== null && quota.used >= quota.limit;
  const aktiv: Lauf | null = start && !beendet.includes(start.id) ? { ...start, fortschritt: 0, sekunden: 0 } : laeuft && !beendet.includes(laeuft.id) ? laeuft : null;
  const ergebnis = !aktiv && letzte && letzte.id === beobachtet && letzte.status !== "laeuft" ? letzte : null;
  useEffect(() => {
    // Fehlgeschlagen oder abgebrochen: beim nächsten Erzeugen diesen Versuch ersetzen
    if (ergebnis?.status === "fehler" || ergebnis?.status === "abgebrochen") setVonId(ergebnis.id);
    // Fertig: direkt zur neuen Bildseite, wie früher
    if (ergebnis?.status === "fertig" && ergebnis.ergebnis_id) router.push(`/app/bilder/${ergebnis.ergebnis_id}`);
  }, [ergebnis?.id, ergebnis?.status, ergebnis?.ergebnis_id, router]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      // Der Server startet den Auftrag im Hintergrund; man bleibt hier und sieht unten den Stand
      const res = await fetch("/api/bilder", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ state: s, provider, quality, von: vonId }) });
      if (!res.ok) throw new Error(await res.text());
      const data = (await res.json()) as { auftrag: number; titel: string };
      setStart({ id: data.auftrag, titel: data.titel });
      setBeobachtet(data.auftrag);
      setVonId(null);
      if (vorlage) window.history.replaceState(null, "", "/app/bilder/erzeugen");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }


  return (
    <form onSubmit={submit} className="bform">
      {!aktiv && !ergebnis && vorlage && vonId === vorlage.id && (
        <div className="msg err" role="status">
          {vorlage.fehler === "Abgebrochen." ? <b>Dieser Versuch wurde abgebrochen.</b> : <><b>Dieser Versuch ist fehlgeschlagen.</b> {vorlage.fehler}</>} Alle Angaben sind übernommen: Ändere bei Bedarf etwas und erzeuge nochmals.
        </div>
      )}
      <fieldset className="fs">
        <legend>1 · Welche Art Bild?</legend>
        <div className="barten" role="radiogroup" aria-label="Bildart">
          {BILDART_IDS.map((id: BildArt) => (
            <button type="button" key={id} role="radio" aria-checked={s.art === id} className={`bart${s.art === id ? " on" : ""}`} onClick={() => setS((p) => mitArt(p, id))} disabled={busy || (nurSvg && !BILDARTEN[id].svg)}>
              {/* Beispielbild aus public/img/bildarten/<id>.jpg (die exakte Zeichnung zeigt dasselbe wie «Mathematische Zeichnung»);
                  fehlt es, bleibt die Fläche einfach farbig */}
              <span className="bart-bild" aria-hidden="true" style={{ backgroundImage: `url(/img/bildarten/${id === "mathe_svg" ? "mathe" : id}.jpg)` }} />
              <b>{BILDARTEN[id].label}</b>
              <span>{BILDARTEN[id].satz}</span>
            </button>
          ))}
        </div>
        {art?.hinweis && <p className="fs-note">{art.hinweis}</p>}
        {nurSvg && <p className="fs-note">Hier ist kein Bilddienst eingerichtet. Verfügbar ist nur die exakte Zeichnung, die die Text-KI erstellt.</p>}
        <p className="bbeispiele">
          <span>Beispiel übernehmen:</span>
          {presets.map((p) => <button type="button" key={p.id} onClick={() => setS(aufNeu(presetState(p.id)))} disabled={busy}>{p.label}</button>)}
          <button type="button" onClick={() => setS(leer())} disabled={busy}>Leeren</button>
        </p>
      </fieldset>

      <fieldset className="fs">
        <legend>2 · Unterricht</legend>
        <p className="mini-label" id="l-einsatz">Einsatz im Unterricht</p>
        <div className="seg" role="group" aria-labelledby="l-einsatz">
          {(Object.keys(EINSATZ_LABELS) as Einsatz[]).map((e) => (
            <button type="button" key={e} className={s.e === e ? "on" : ""} aria-pressed={s.e === e} onClick={() => set("e", e)} disabled={busy}>{EINSATZ_LABELS[e]}</button>
          ))}
        </div>
        <Field s={s} set={set} busy={busy} k="thema" label="Thema" ph="z. B. Pflege: Blutdruck messen" />
      </fieldset>

      <fieldset className="fs">
        <legend>3 · Bild</legend>
        <Field s={s} set={set} busy={busy} k="szene" label="Was soll zu sehen sein?" hint="Wer, was, wo. Weitere wichtige Dinge je auf einer eigenen Zeile." rows={5}
          ph={"Eine erwachsene, fiktive Person formt an einem Arbeitstisch in einer Backstube einen Brotlaib\nTeigkarte, Schüssel und etwas Mehl auf dem Tisch\nim Hintergrund ein Backofen"} />
        <Field s={s} set={set} busy={busy} k="muss" label="Muss gut erkennbar sein" hint="optional" ph="z. B. Hände, Teig und Werkzeuge vollständig sichtbar" />
        <details className="bmehr">
          <summary>Weitere Einstellungen</summary>
          <p className="small-note">Die Bildart setzt hier schon passende Werte. Ändere nur, was du anders willst.</p>
          <div className="form-grid">
            <div>
              <label htmlFor="b-persp">Perspektive / Ausschnitt</label>
              <select id="b-persp" value={s.persp} onChange={(e) => set("persp", e.target.value)} disabled={busy}>
                {PERSPEKTIVEN.map((v) => <option key={v} value={v}>{v || "– offen lassen –"}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="b-format">Seitenverhältnis</label>
              <select id="b-format" value={s.format} onChange={(e) => set("format", e.target.value)} disabled={busy}>
                {FORMATE.map((v) => <option key={v}>{v}</option>)}
              </select>
            </div>
          </div>
          <Field s={s} set={set} busy={busy} k="platz" label="Platzierung" hint="optional" rows={2} ph="Hauptmotiv rechts, links freie Fläche für Titel" />
          <Field s={s} set={set} busy={busy} k="licht" label="Licht und Farben" ph="helles, weiches Tageslicht; dezente Farben; ruhiger Hintergrund" />
          <p className="mini-label" id="l-aus">Ausschlüsse</p>
          <div className="xchecks" role="group" aria-labelledby="l-aus">
            {AUSSCHLUESSE.map((x) => (
              <label key={x} className="xcheck">
                <input type="checkbox" checked={s.x.includes(x)} onChange={() => toggleX(x)} disabled={busy} />{x}
              </label>
            ))}
          </div>
          <p className="mini-label" id="l-qual">Qualität</p>
          <div className="seg" role="group" aria-labelledby="l-qual">
            <button type="button" className={quality === "medium" ? "on" : ""} aria-pressed={quality === "medium"} onClick={() => setQuality("medium")} disabled={busy}>Standard</button>
            <button type="button" className={quality === "high" ? "on" : ""} aria-pressed={quality === "high"} onClick={() => setQuality("high")} disabled={busy}>Hoch (langsamer)</button>
          </div>
        </details>
      </fieldset>

      <section className="bsum" aria-labelledby="h-bp">
        <h2 id="h-bp">{svgArt ? "Auftrag an die Text-KI" : "Bildprompt"}</h2>
        <p className="bsum-note">{svgArt ? "Die Text-KI von Infomaniak (Schweiz) zeichnet daraus eine exakte Vektorgrafik, herunterladbar als PDF. Entsteht laufend aus deinen Angaben." : "Entsteht laufend aus deinen Angaben."}</p>
        <pre className="prompt-box">{prompt}</pre>
        <p className="bsum-note">Arbeitsauftrag zu diesem Einsatz: «{TASKS[s.e]}»</p>
        {providers.length > 1 && !svgArt && (
          <>
            <p className="bsum-label" id="l-dienst">Bilddienst</p>
            <div className="seg" role="group" aria-labelledby="l-dienst">
              {providers.map((p) => (
                <button type="button" key={p.id} className={provider === p.id ? "on" : ""} aria-pressed={provider === p.id} onClick={() => setProvider(p.id)} disabled={busy} title={p.model}>{p.label}</button>
              ))}
            </div>
          </>
        )}
        {quota.limit !== null && (
          <p className={`bsum-note${exhausted ? " strong" : ""}`}>
            Diesen Monat {quota.used} von {quota.limit} Bildern erzeugt (jede Nachbesserung zählt 1 Bild).
            {exhausted ? " Das Kontingent ist aufgebraucht und wird am Monatsersten zurückgesetzt." : ""}
          </p>
        )}
        <div className="form-acts">
          <button className="btn terra cta" disabled={busy || exhausted || !!aktiv}>{busy ? "Wird gestartet …" : "Bild erzeugen"}</button>
          {!aktiv && <span className="bsum-note">Dauer 20 bis 90 Sekunden. Das Bild entsteht im Hintergrund weiter, auch wenn du die Seite verlässt.</span>}
        </div>
        {aktiv && (
          <div className="erz-lauf">
            <AuftragLauf key={aktiv.id} id={aktiv.id} text={`«${aktiv.titel}» wird erzeugt …`} fortschritt={aktiv.fortschritt} sekunden={aktiv.sekunden} art="bild"
              onEnde={() => setBeendet((b) => [...b, aktiv.id])} />
            <p className="small-note">Du kannst hier bleiben, die Seite verlassen oder dich abmelden. Ist das Bild fertig, öffnet sich hier die Bildseite; sonst findest du es unter <a href="/app/bilder">Bilder</a>.</p>
          </div>
        )}
        {ergebnis?.status === "abgebrochen" && <div className="msg err" role="status"><b>Bild abgebrochen.</b> Deine Angaben sind noch da.</div>}
        {ergebnis?.status === "fehler" && <div className="msg err" role="alert"><b>Bild fehlgeschlagen.</b> {ergebnis.fehler} Deine Angaben sind noch da: Ändere bei Bedarf etwas und erzeuge nochmals.</div>}
        {error && <div className="msg err">{error}</div>}
      </section>
    </form>
  );
}
