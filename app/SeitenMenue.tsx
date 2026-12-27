"use client";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";

/** Handy: Navigation, Kontingent und Konto hinter einem Menüknopf. Am PC ist der Knopf ausgeblendet und alles sichtbar (CSS). */
export default function SeitenMenue({ children }: { children: React.ReactNode }) {
  const [offen, setOffen] = useState(false);
  const pfad = usePathname();
  useEffect(() => setOffen(false), [pfad]);
  return (
    <>
      <button type="button" className="side-menue" aria-expanded={offen} aria-controls="side-inhalt" onClick={() => setOffen((o) => !o)}>
        {offen ? "Schliessen" : "Menü"}
      </button>
      <div id="side-inhalt" className={`side-inhalt${offen ? " offen" : ""}`}>{children}</div>
    </>
  );
}
