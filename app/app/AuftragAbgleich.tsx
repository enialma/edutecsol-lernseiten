"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";

/**
 * Gleicht die Anzeige mit dem tatsächlich laufenden Auftrag ab. Browser (v. a. beim Wiederherstellen eines Tabs oder mit
 * «Zurück») und Next.js zeigen sonst manchmal eine gespeicherte Fassung der Seite von vor dem Start oder dem Ende eines Auftrags.
 * bekannt: id des laufenden Auftrags beim Erzeugen dieser Ansicht (null = keiner). Weicht der Stand ab, wird einmal neu geladen.
 * Geprüft beim Anzeigen, beim Wiederherstellen aus dem Browser-Speicher und beim Zurückkehren in den Tab.
 * Die Abfrage liegt ausserhalb der Middleware und zählt nicht als Aktivität (automatische Abmeldung).
 */
/** bereich: «bild» auf den Bilder-Seiten (eigener laufender Auftrag neben Lernseiten). */
export default function AuftragAbgleich({ bekannt, bereich = "seite" }: { bekannt: number | null; bereich?: "seite" | "bild" }) {
  const router = useRouter();
  useEffect(() => {
    let weg = false;
    async function pruefen() {
      try {
        const res = await fetch(`/api/auftraege${bereich === "bild" ? "?bereich=bild" : ""}`, { cache: "no-store" });
        if (!res.ok || weg) return;
        const { laeuft } = (await res.json()) as { laeuft: { id: number } | null };
        if ((laeuft?.id ?? null) !== bekannt) router.refresh();
      } catch {
        // Netz kurz weg: die Anzeige bleibt, wie sie ist
      }
    }
    const beiPageshow = (e: PageTransitionEvent) => { if (e.persisted) void pruefen(); };
    const beiSichtbar = () => { if (document.visibilityState === "visible") void pruefen(); };
    void pruefen();
    window.addEventListener("pageshow", beiPageshow);
    document.addEventListener("visibilitychange", beiSichtbar);
    return () => {
      weg = true;
      window.removeEventListener("pageshow", beiPageshow);
      document.removeEventListener("visibilitychange", beiSichtbar);
    };
  }, [bekannt, bereich, router]);
  return null;
}
