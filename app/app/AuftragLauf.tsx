"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { abbruchKosten, kontZahl } from "@/lib/kontingent";

/**
 * Ladekreis für einen Auftrag im Hintergrund (Erzeugen oder Nachbessern): fragt alle 4 Sekunden /api/auftraege ab,
 * zeigt Dauer und empfangene Zeichen und lädt die Seite neu, sobald der Auftrag fertig oder fehlgeschlagen ist.
 * Neu geladen wird nur dann, damit die Abfragen nicht als Aktivität zählen (automatische Abmeldung).
 * art: für den Knopf «Abbrechen» (Erzeugen kostet je nach Laufzeit Kontingent, Nachbessern nicht); ohne art kein Knopf.
 * onEnde: wird aufgerufen, bevor neu geladen wird (z. B. damit das Formular den Auftrag nicht mehr als laufend führt).
 */
export default function AuftragLauf({ id, text, fortschritt, sekunden, art, onEnde }: {
  id: number; text: string; fortschritt: number; sekunden: number; art?: "erzeugen" | "nachbessern" | "bild" | "bild_nachbessern"; onEnde?: () => void;
}) {
  const router = useRouter();
  const [zeichen, setZeichen] = useState(fortschritt);
  const [start] = useState(() => Date.now() - sekunden * 1000);
  const [jetzt, setJetzt] = useState(() => Date.now());
  const [bricht, setBricht] = useState(false);
  // Aktuelle Rückruffunktion, ohne die Abfrage bei jedem Neuzeichnen neu zu starten
  const endeRef = useRef(onEnde);
  useEffect(() => { endeRef.current = onEnde; }, [onEnde]);
  const stopRef = useRef<() => void>(() => {});

  useEffect(() => {
    let aktiv = true;
    const uhr = setInterval(() => setJetzt(Date.now()), 1000);
    const abfrage = setInterval(async () => {
      try {
        const res = await fetch(`/api/auftraege?id=${id}`, { cache: "no-store" });
        if (res.status === 401) return stop();
        if (!res.ok) return;
        const a = (await res.json()) as { status: string; fortschritt?: number };
        if (!aktiv) return;
        if (a.status === "laeuft") setZeichen(a.fortschritt ?? 0);
        else {
          stop();
          endeRef.current?.();
          router.refresh();
        }
      } catch {
        // Netz kurz weg: beim nächsten Mal wieder versuchen
      }
    }, 4000);
    function stop() {
      aktiv = false;
      clearInterval(uhr);
      clearInterval(abfrage);
    }
    stopRef.current = stop;
    return stop;
  }, [id, router]);

  const s = Math.max(0, Math.round((jetzt - start) / 1000));
  const dauer = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

  async function abbrechen(e: React.MouseEvent) {
    // Steht der Ladekreis in einer anklickbaren Zeile, soll der Klick nur abbrechen
    e.preventDefault();
    e.stopPropagation();
    const kosten = art === "erzeugen" ? abbruchKosten(Math.round((Date.now() - start) / 1000)) : 0;
    const frage = art === "erzeugen"
      ? `Erzeugung abbrechen? Es entsteht keine Seite. ${kosten > 0 ? `Nach dieser Laufzeit zählt der Abbruch ${kontZahl(kosten)} im Kontingent.` : "Unter 2 Minuten zählt der Abbruch nicht zum Kontingent (ab 2 Minuten 0.5, über 3 Minuten 1)."}`
      : art === "bild"
        ? "Bild abbrechen? Es entsteht kein Bild, im Kontingent zählt es nicht."
        : art === "bild_nachbessern"
          ? "Nachbessern abbrechen? Das Bild bleibt unverändert, im Kontingent zählt es nicht."
          : "Nachbessern abbrechen? Die Seite bleibt unverändert, im Kontingent zählt es nicht.";
    if (!window.confirm(frage)) return;
    setBricht(true);
    try {
      const res = await fetch("/api/auftraege/abbrechen", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id }) });
      if (!res.ok) throw new Error(await res.text());
    } catch (err) {
      setBricht(false);
      window.alert(err instanceof Error ? err.message : String(err));
      return;
    }
    // Abgebrochen oder war schon fertig: die Ansicht zeigt den neuen Stand
    stopRef.current();
    endeRef.current?.();
    router.refresh();
  }

  return (
    <span className="lauf" role="status">
      <i className="lauf-kreis" aria-hidden="true" />
      <span>
        {bricht ? "Wird abgebrochen …" : text} <span className="lauf-info" suppressHydrationWarning>{dauer}{zeichen > 0 ? ` · ${zeichen.toLocaleString("de-CH")} Zeichen` : ""}</span>
      </span>
      {art && <button type="button" className="lauf-abbrechen" onClick={abbrechen} disabled={bricht}>Abbrechen</button>}
    </span>
  );
}
