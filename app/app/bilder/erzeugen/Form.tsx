"use client";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AUSSCHLUESSE, BASE, EINSATZ_LABELS, FORMATE, PERSPEKTIVEN, STILE, TASKS, buildPrompt, decodeState, presetState,
  type BildState, type Einsatz,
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
  const [s, setS] = useState<BildState>(() => vorlage?.state ?? ((initial && decodeState(initial)) || presetState("backstube")));
  const [provider, setProvider] = useState(vorlage && providers.some((p) => p.id === vorlage.provider) ? vorlage.provider : providers[0].id);
  const [quality, setQuality] = useState<"medium" | "high">(vorlage?.quality ?? "medium");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [preset, setPreset] = useState<string | null>(initial || vorlage ? null : "backstube");
  // Fehlgeschlagener Versuch, aus dem diese Angaben stammen (wird beim nächsten Erzeugen ersetzt)
  const [vonId, setVonId] = useState<number | null>(vorlage?.id ?? null);
  // Hier gestarteter Auftrag; beobachtet = dessen Ergebnis wird angezeigt; beendet = schon fertig gemeldete
  const [start, setStart] = useState<{ id: number; titel: string } | null>(null);
  const [beobachtet, setBeobachtet] = useState<number | null>(laeuft?.id ?? null);
  const [beendet, setBeendet] = useState<number[]>([]);
  const set = <K extends keyof BildState>(k: K, v: BildState[K]) => { setPreset(null); setS((p) => ({ ...p, [k]: v })); };
  const toggleX = (x: string) => set("x", s.x.includes(x) ? s.x.filter((v) => v !== x) : [...s.x, x]);

  // Teilen-Link des kostenlosen Generators (#r=…) ebenfalls annehmen
  useEffect(() => {
    const m = location.hash.match(/^#r=(.+)$/);
    if (m) { const d = decodeState(m[1]); if (d) { setS(d); setPreset(null); } }
  }, []);

  const prompt = useMemo(() => buildPrompt(s), [s]);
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
        <legend>Schnellstart</legend>
        <p className="fs-lead">Ein Beispiel-Rezept übernehmen und anpassen.</p>
        <div className="seg">
          {presets.map((p) => (
            <button type="button" key={p.id} className={preset === p.id ? "on" : ""} aria-pressed={preset === p.id} onClick={() => { setS(presetState(p.id)); setPreset(p.id); }} disabled={busy}>{p.label}</button>
          ))}
          <button type="button" onClick={() => { setS({ ...BASE }); setPreset(null); }} disabled={busy}>Zurücksetzen</button>
        </div>
      </fieldset>

      <fieldset className="fs">
        <legend>1 · Planung</legend>
        <p className="mini-label" id="l-einsatz">Einsatz im Unterricht</p>
        <div className="seg" role="group" aria-labelledby="l-einsatz">
          {(Object.keys(EINSATZ_LABELS) as Einsatz[]).map((e) => (
            <button type="button" key={e} className={s.e === e ? "on" : ""} aria-pressed={s.e === e} onClick={() => set("e", e)} disabled={busy}>{EINSATZ_LABELS[e]}</button>
          ))}
        </div>
        <div className="form-grid">
          <Field s={s} set={set} busy={busy} k="thema" label="Unterrichtsthema" rows={2} ph="z. B. Arbeitsabläufe im Beruf" />
          <Field s={s} set={set} busy={busy} k="ziel" label="Die Lernenden sollen mit dem Bild …" rows={3} ph="… Beobachtungen von Vermutungen unterscheiden" />
        </div>
      </fieldset>

      <fieldset className="fs">
        <legend>2 · Bild beschreiben</legend>
        <div className="form-grid">
          <div>
            <label htmlFor="b-stil">Darstellungsstil</label>
            <select id="b-stil" value={s.stil} onChange={(e) => set("stil", e.target.value)} disabled={busy}>
              {STILE.map((v) => <option key={v}>{v}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="b-persp">Perspektive / Ausschnitt</label>
            <select id="b-persp" value={s.persp} onChange={(e) => set("persp", e.target.value)} disabled={busy}>
              {PERSPEKTIVEN.map((v) => <option key={v} value={v}>{v || "– offen lassen –"}</option>)}
            </select>
          </div>
        </div>
        <Field s={s} set={set} busy={busy} k="motiv" label="Motiv" hint="Wer oder was ist zu sehen?" rows={2} ph="eine erwachsene, fiktive Person" />
        <Field s={s} set={set} busy={busy} k="handlung" label="Handlung" hint="Was passiert? Mehrere Zeilen möglich" rows={3} ph="formt einen Brotlaib" />
        <Field s={s} set={set} busy={busy} k="umgebung" label="Umgebung" hint="Wo findet die Szene statt?" ph="an einem Arbeitstisch in einer fiktiven Backstube" />
        <Field s={s} set={set} busy={busy} k="details" label="Wichtige sichtbare Details" hint="eines pro Zeile, möglichst nicht mehr als fünf" rows={3} />
        <Field s={s} set={set} busy={busy} k="platz" label="Platzierung" hint="optional, mehrere Zeilen möglich" rows={2} ph="Hauptmotiv rechts, links freie Fläche für Titel" />
        <Field s={s} set={set} busy={busy} k="licht" label="Licht und Farben" ph="helles, weiches Tageslicht; dezente Farben; ruhiger Hintergrund" />
      </fieldset>

      <fieldset className="fs">
        <legend>3 · Anforderungen</legend>
        <Field s={s} set={set} busy={busy} k="muss" label="Muss für die Aufgabe unbedingt sichtbar sein" ph="Hände, Teig und Werkzeuge vollständig sichtbar" />
        <p className="mini-label" id="l-aus">Ausschlüsse</p>
        <div className="xchecks" role="group" aria-labelledby="l-aus">
          {AUSSCHLUESSE.map((x) => (
            <label key={x} className="xcheck">
              <input type="checkbox" checked={s.x.includes(x)} onChange={() => toggleX(x)} disabled={busy} />{x}
            </label>
          ))}
        </div>
        <div className="form-grid">
          <div>
            <label htmlFor="b-format">Seitenverhältnis</label>
            <select id="b-format" value={s.format} onChange={(e) => set("format", e.target.value)} disabled={busy}>
              {FORMATE.map((v) => <option key={v}>{v}</option>)}
            </select>
          </div>
          <div>
            <p className="mini-label" id="l-qual">Qualität</p>
            <div className="seg" role="group" aria-labelledby="l-qual">
              <button type="button" className={quality === "medium" ? "on" : ""} aria-pressed={quality === "medium"} onClick={() => setQuality("medium")} disabled={busy}>Standard</button>
              <button type="button" className={quality === "high" ? "on" : ""} aria-pressed={quality === "high"} onClick={() => setQuality("high")} disabled={busy}>Hoch (langsamer)</button>
            </div>
          </div>
        </div>
      </fieldset>

      <fieldset className="fs">
        <legend>4 · Mein Bilder-Rezept</legend>
        <p className="fs-lead">Wird mit dem Bild gespeichert und erscheint auf der Bildseite als Planungstext.</p>
        <Field s={s} set={set} busy={busy} k="braucht" label="Dafür brauche ich eine Darstellung, die …" ph="… eine fiktive Arbeitssituation mit gut sichtbaren Werkzeugen zeigt" />
        <Field s={s} set={set} busy={busy} k="pruefe" label="Vor dem Einsatz prüfe ich, …" ph="… ob Tätigkeit und Werkzeuge fachlich stimmen" />
      </fieldset>

      <section className="bsum" aria-labelledby="h-bp">
        <h2 id="h-bp">Bildprompt</h2>
        <p className="bsum-note">Entsteht laufend aus deinen Angaben.</p>
        <pre className="prompt-box">{prompt}</pre>
        <p className="bsum-note">Arbeitsauftrag zu diesem Einsatz: «{TASKS[s.e]}»</p>
        {providers.length > 1 && (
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
