import type { BotId } from "@/lib/assistenten";

const ICONS: Record<BotId, React.ReactNode> = {
  fall: <path d="M4 8h16v11H4zM9 8V5h6v3M4 13h16" />,
  pruef: <path d="M5 11l4 4L19 5M5 20h14" />,
  text: <path d="M4 6h16M4 11h11M4 16h7M16 17l2 2 4-5" />,
  plan: <><circle cx="12" cy="12" r="8" /><path d="M12 7v5l3 2" /></>,
  brief: <path d="M3 6h18v12H3zM3 7l9 7 9-7" />,
};

/** Symbol des Assistenten (Auswahl, letzte Gespräche, Antworten); reine Zierde. */
export default function BotIcon({ id }: { id: BotId }) {
  return (
    <svg className="as-icon" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{ICONS[id]}</svg>
  );
}
