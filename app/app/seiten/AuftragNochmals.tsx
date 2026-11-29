"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";

/** «Erneut versuchen» für eine fehlgeschlagene Erzeugung: gleiche Angaben, gleiches Material (gespeichert im Auftrag). bild: Bild-Erzeugung. */
export default function AuftragNochmals({ id, bild = false }: { id: number; bild?: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [fehler, setFehler] = useState<string | null>(null);

  async function nochmals() {
    setBusy(true);
    setFehler(null);
    const fd = new FormData();
    fd.set("retry", String(id));
    try {
      const res = bild
        ? await fetch("/api/bilder", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ retry: id }) })
        : await fetch("/api/erzeugen", { method: "POST", body: fd });
      if (!res.ok) throw new Error(await res.text());
      router.refresh();
    } catch (e) {
      setFehler(e instanceof Error ? e.message : String(e));
      setBusy(false);
    }
  }

  return (
    <>
      <button type="button" className="btn small" onClick={nochmals} disabled={busy}>{busy ? "Wird gestartet …" : "Erneut versuchen"}</button>
      {fehler && <span className="lauf-fehler" role="alert">{fehler}</span>}
    </>
  );
}
