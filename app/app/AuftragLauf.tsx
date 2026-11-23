"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

/**
 * Ladekreis für einen Auftrag im Hintergrund (Erzeugen oder Nachbessern): fragt alle 4 Sekunden /api/auftraege ab,
 * zeigt Dauer und empfangene Zeichen und lädt die Seite neu, sobald der Auftrag fertig oder fehlgeschlagen ist.
 * Neu geladen wird nur dann, damit die Abfragen nicht als Aktivität zählen (automatische Abmeldung).
 */
/** onEnde: wird aufgerufen, bevor neu geladen wird (z. B. damit das Formular den Auftrag nicht mehr als laufend führt). */
export default function AuftragLauf({ id, text, fortschritt, sekunden, onEnde }: { id: number; text: string; fortschritt: number; sekunden: number; onEnde?: () => void }) {
  const router = useRouter();
  const [zeichen, setZeichen] = useState(fortschritt);
  const [start] = useState(() => Date.now() - sekunden * 1000);
  const [jetzt, setJetzt] = useState(() => Date.now());
  // Aktuelle Rückruffunktion, ohne die Abfrage bei jedem Neuzeichnen neu zu starten
  const endeRef = useRef(onEnde);
  useEffect(() => { endeRef.current = onEnde; }, [onEnde]);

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
    return stop;
  }, [id, router]);

  const s = Math.max(0, Math.round((jetzt - start) / 1000));
  const dauer = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
  return (
    <span className="lauf" role="status">
      <i className="lauf-kreis" aria-hidden="true" />
      <span>
        {text} <span className="lauf-info" suppressHydrationWarning>{dauer}{zeichen > 0 ? ` · ${zeichen.toLocaleString("de-CH")} Zeichen` : ""}</span>
      </span>
    </span>
  );
}
