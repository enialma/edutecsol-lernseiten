"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";

/**
 * Bild nachbessern: Auftrag → /api/bilder startet einen Auftrag im Hintergrund → Bildseite neu laden (dort Ladekreis).
 * Ergebnis als neue Fassung desselben Bildes (gleicher Bildlink, vorgewählt, höchstens 7) oder als eigenes Bild mit eigenem Link.
 * darfFassung: eigenes Bild (oder Admin); fremde Bilder lassen sich nur als eigenes Bild nachbessern.
 * rest: übrige Nachbesserungen als Fassung (null = ohne Grenze). vorgabe: Auftrag eines fehlgeschlagenen Versuchs.
 * extra: Knöpfe rechts neben «Nachbessern» (Fassungen); ausserhalb des Formulars, damit dort eigene Formulare möglich sind.
 */
export default function EditForm({ imageId, suggestions, canEdit, swissOnly = false, exhausted, darfFassung, rest, vorgabe = "", extra, hinweis }: {
  imageId: number; suggestions: string[]; canEdit: boolean; swissOnly?: boolean; exhausted: boolean;
  darfFassung: boolean; rest: number | null; vorgabe?: string; extra?: React.ReactNode; hinweis?: string;
}) {
  const router = useRouter();
  const fassungMoeglich = darfFassung && rest !== 0;
  const [text, setText] = useState(vorgabe);
  const [alsBild, setAlsBild] = useState(!fassungMoeglich);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!text.trim() || busy) return;
    setError(null);
    setBusy(true);
    try {
      const res = await fetch("/api/bilder", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ parentId: imageId, instruction: text.trim(), quality: "medium", alsBild: alsBild || !fassungMoeglich }),
      });
      if (!res.ok) throw new Error(await res.text());
      setText("");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  // Ohne Nachbessern (Schulmodus «KI nur Schweiz», kein OpenAI) bleiben die Fassungen trotzdem erreichbar
  if (!canEdit) return (
    <>
      <p className="small-note">{hinweis ?? (swissOnly ? "Nachbessern läuft über OpenAI (USA) und ist an deiner Schule ausgeschaltet. Passe stattdessen das Rezept an und erzeuge neu." : "Nachbessern braucht den Bilddienst OpenAI (nicht konfiguriert).")}</p>
      {extra && <div className="nb-knoepfe">{extra}</div>}
    </>
  );

  return (
    <div className="nb-form">
      <p className="box-text soft">
        Eine Sache pro Schritt. Klick auf einen Vorschlag übernimmt ihn ins Feld; du kannst ihn anpassen. Das Nachbessern läuft im Hintergrund weiter, auch wenn du die Seite verlässt. Jede Nachbesserung zählt 1 Bild im Kontingent.
      </p>
      <form id="bnb-form" onSubmit={submit}>
        <div className="fixes" role="group" aria-label="Vorschläge">
          {suggestions.map((t) => <button type="button" key={t} onClick={() => setText(t)} disabled={busy}>{t}</button>)}
        </div>
        <label htmlFor="nb-text" className="sr">Änderungsauftrag</label>
        <textarea id="nb-text" rows={3} value={text} onChange={(e) => setText(e.target.value)} disabled={busy} placeholder="Änderungsauftrag, z. B. «Entferne alle Schrift im Bild. Behalte die übrige Szene unverändert bei.»" />
        <fieldset className="bnb-wahl" disabled={busy}>
          <legend className="sr">Wie soll das Ergebnis gespeichert werden?</legend>
          <label className={!fassungMoeglich ? "aus" : undefined}>
            <input type="radio" name="bnb-art" checked={!alsBild && fassungMoeglich} onChange={() => setAlsBild(false)} disabled={!fassungMoeglich} />
            <span><b>Neue Fassung</b> dieses Bildes: der Bildlink bleibt gleich und zeigt das neue Bild{rest !== null ? ` (noch ${rest} von 7)` : ""}</span>
          </label>
          <label>
            <input type="radio" name="bnb-art" checked={alsBild || !fassungMoeglich} onChange={() => setAlsBild(true)} />
            <span><b>Als eigenes Bild</b> mit eigenem Bildlink speichern, dieses bleibt unverändert</span>
          </label>
          {!darfFassung && <p className="small-note">Fremde Bilder lassen sich nur als eigenes Bild nachbessern.</p>}
          {darfFassung && rest === 0 && <p className="small-note">Dieses Bild wurde schon 7-mal als Fassung nachgebessert. Als eigenes Bild geht es weiter.</p>}
        </fieldset>
      </form>
      <div className="form-acts nb-knoepfe">
        <button className="btn" form="bnb-form" disabled={busy || exhausted || !text.trim()}>{busy ? "Wird gestartet …" : "Nachbessern"}</button>
        {extra}
        {exhausted && <span className="small-note err-text">Monatskontingent aufgebraucht.</span>}
      </div>
      {error && <div className="msg err">{error}</div>}
    </div>
  );
}
