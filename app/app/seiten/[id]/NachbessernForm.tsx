"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";

/**
 * Freier Auftrag der Lehrperson → /api/nachbessern startet einen Auftrag im Hintergrund → Detailseite neu laden;
 * dort zeigt die Karte den Ladekreis, bis die Nachbesserung fertig ist (auch wenn die Seite zwischendurch verlassen wird).
 * vorgabe: Text eines fehlgeschlagenen Auftrags zum Anpassen und erneut Senden.
 * extra: weitere Knöpfe rechts neben «Nachbessern» (z. B. Fassungen); stehen ausserhalb des Formulars, damit dort eigene Formulare möglich sind.
 */
export default function NachbessernForm({ pageId, maxLen, extra, vorgabe = "" }: { pageId: number; maxLen: number; extra?: React.ReactNode; vorgabe?: string }) {
  const router = useRouter();
  const [auftrag, setAuftrag] = useState(vorgabe);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy || !auftrag.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/nachbessern", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: pageId, auftrag }),
      });
      if (!res.ok) throw new Error(await res.text());
      setAuftrag("");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <form id="nb-form" onSubmit={submit}>
        <label htmlFor="auftrag" className="sr">Was soll an der Seite geändert werden?</label>
        <textarea id="auftrag" rows={4} maxLength={maxLen} value={auftrag} onChange={(e) => setAuftrag(e.target.value)} disabled={busy} required
          placeholder="z. B. Aufgabe 2 mit kleineren Zahlen, und im Zugang A einen zusätzlichen Hinweis zur Formel" />
      </form>
      <div className="between nb-acts">
        <div className="nb-knoepfe">
          <button className="btn" form="nb-form" disabled={busy || !auftrag.trim()}>{busy ? "Wird gestartet …" : "Nachbessern"}</button>
          {extra}
        </div>
        <span className="small-note">{auftrag.length.toLocaleString("de-CH")} / {maxLen.toLocaleString("de-CH")}</span>
      </div>
      {error && <div className="msg err" role="alert">{error}</div>}
    </div>
  );
}
