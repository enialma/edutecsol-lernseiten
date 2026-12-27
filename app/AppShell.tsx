import { Fragment } from "react";
import Link from "next/link";
import { auth, signOut } from "@/auth";
import { PROVIDER_LABELS, providersFor } from "@/lib/ai";
import { isSwissOnly, schoolLicenseOf } from "@/lib/users";
import { billingOf } from "@/lib/billing";
import { IS_PREVIEW_DB } from "@/lib/db";
import { imageQuotaFor, quotaFor } from "@/lib/quota";
import { kontZahl } from "@/lib/kontingent";
import { assistentQuotaFor } from "@/lib/assistent";
import IdleLogout from "./IdleLogout";
import SeitenMenue from "./SeitenMenue";

// Rahmen des geschützten Bereichs: Seitenleiste in Navy (Navigation, Kontingent, Konto) und Arbeitsfläche.
// Auf schmalen Bildschirmen rutscht die Seitenleiste nach oben, ihr Inhalt liegt hinter dem Menüknopf (SeitenMenue, .shell in globals.css).

export type ShellKey = "start" | "neu" | "assistent" | "sammlung" | "klassen" | "bilder" | "benutzer";

const ICONS: Record<ShellKey, React.ReactNode> = {
  start: <path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" />,
  neu: <path d="M12 5v14M5 12h14" />,
  assistent: <path d="M5 4h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-6l-5 4v-4H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM8 9h8M8 13h5" />,
  sammlung: <path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />,
  klassen: <path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" />,
  bilder: <><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M3 16l5-5 4 4 3-3 6 6" /></>,
  benutzer: <><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></>,
};

function Icon({ k }: { k: ShellKey }) {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {ICONS[k]}
    </svg>
  );
}

function initials(name: string): string {
  const parts = name.replace(/@.*/, "").split(/[\s._-]+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "") + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase() || "?";
}

function QuotaRow({ label, used, limit }: { label: string; used: number; limit: number | null }) {
  const pct = limit ? Math.min(100, Math.round((used / limit) * 100)) : 0;
  return (
    <div className="q">
      <div className="q-line"><span>{label}</span><span>{limit === null ? kontZahl(used) : `${kontZahl(used)} / ${limit}`}</span></div>
      {limit !== null && <div className="q-bar" aria-hidden="true"><div style={{ width: `${pct}%` }} /></div>}
    </div>
  );
}

export default async function AppShell({ active, children }: { active?: ShellKey; children: React.ReactNode }) {
  const session = await auth();
  const u = session!.user;
  const userId = Number(u.id);
  const isAdmin = u.role === "admin";
  const [quota, bilder, billing, schule, assistent] = await Promise.all([quotaFor(userId, isAdmin), imageQuotaFor(userId, isAdmin), billingOf(userId), schoolLicenseOf(userId),
    // Eigene Tabellen: Ein Fehler hier darf die übrigen Seiten nicht mitreissen, dann fehlt nur diese Zeile
    assistentQuotaFor(userId, isAdmin).catch(() => null)]);
  const swissOnly = await isSwissOnly(userId);
  // Mit Schullizenz oder «KI nur Schweiz» steht Infomaniak vorne
  const [erster, ...weitere] = providersFor(swissOnly).sort((a, b) => (schule || swissOnly ? Number(b === "infomaniak") - Number(a === "infomaniak") : 0));
  const name = u.name || u.email || "";
  const monat = new Date().toLocaleDateString("de-CH", { month: "long", timeZone: "Europe/Zurich" });
  // Nächster Monatserster (Schweizer Zeit), an dem das Kontingent zurückgesetzt wird, z. B. «1.12.2026»
  const [jahr, mon] = new Date().toLocaleDateString("en-CA", { year: "numeric", month: "numeric", timeZone: "Europe/Zurich" }).split("-").map(Number);
  const reset = mon === 12 ? `1.1.${jahr + 1}` : `1.${mon + 1}.${jahr}`;
  const konto = billing.subscriptionId ? "Abo aktiv" : schule ? `Schullizenz ${schule.name}, gültig bis ${schule.until}` : billing.validUntil ? `Zugang bis ${billing.validUntil}` : isAdmin ? "Admin" : "";

  const nav: { k: ShellKey; href: string; label: string }[] = [
    { k: "start", href: "/app", label: "Übersicht" },
    { k: "neu", href: "/app/erzeugen", label: "Neue Seite" },
    { k: "assistent", href: "/app/assistent", label: "Assistent" },
    { k: "sammlung", href: "/app/seiten", label: "Sammlung" },
    { k: "klassen", href: "/app/gruppen", label: "Klassen und Gruppen" },
    { k: "bilder", href: "/app/bilder", label: "Bilder" },
    ...(isAdmin ? [{ k: "benutzer" as const, href: "/admin/benutzer", label: "Benutzer" }] : []),
  ];

  return (
    <div className="shell">
      <aside className="side">
        <div className="side-brand">
          <Link href="/app" className="name">Lernwege</Link>
          <span className="by">von EDUTECSOL</span>
          {IS_PREVIEW_DB && <span className="side-test">Testplattform</span>}
        </div>

        <SeitenMenue>
        <nav className="side-nav" aria-label="Hauptnavigation">
          {nav.map((n) => (
            <Fragment key={n.k}>
              <Link href={n.href} className={active === n.k ? "on" : undefined} aria-current={active === n.k ? "page" : undefined}>
                <Icon k={n.k} />{n.label}
              </Link>
              {n.k === "bilder" && (
                <>
                  <a className="unter" href="/bild-generator.html">Bildprompt-Generator</a>
                  <a className="unter" href="/prompt-generator-v2.html">Prompt-Generator</a>
                </>
              )}
            </Fragment>
          ))}
        </nav>

        <section className="side-quota" aria-label="Kontingent">
          <div className="side-label">Kontingent {monat}</div>
          {erster && <QuotaRow label={PROVIDER_LABELS[erster]} used={quota[erster].used} limit={quota[erster].limit} />}
          <details>
          <summary>Alle Kontingente</summary>
          {weitere.map((p) => <QuotaRow key={p} label={PROVIDER_LABELS[p]} used={quota[p].used} limit={quota[p].limit} />)}
          <QuotaRow label="Bilder" used={bilder.used} limit={bilder.limit} />
          {assistent && <QuotaRow label="Assistent-Nachrichten" used={assistent.used} limit={assistent.limit} />}
          <div className="side-note">{isAdmin ? "Als Admin ohne Limit, gezählt wird trotzdem." : `Genutzt in diesem Monat (Nachbessern zählt 0.2). Wird am ${reset} zurückgesetzt.`}</div>
          </details>
        </section>

        <div className="side-user">
          <span className="avatar" aria-hidden="true">{initials(name)}</span>
          <span className="who"><span>{name}</span>{konto && <small>{konto}</small>}</span>
          <form action={async () => { "use server"; await signOut({ redirectTo: "/" }); }}>
            <button className="side-out">Abmelden</button>
          </form>
        </div>

        <div className="side-foot">
          <Link href="/">Startseite</Link>
          <Link href="/datenschutz">Datenschutz</Link>
          <Link href="/agb">AGB</Link>
          <Link href="/updates">Updates</Link>
          <Link href="/lizenzen">Lizenzen</Link>
        </div>
        </SeitenMenue>
      </aside>

      <main className="work">
        <div className="work-in">{children}</div>
      </main>
      <IdleLogout logout={async () => { "use server"; await signOut({ redirectTo: "/login?abgemeldet=1" }); }} />
    </div>
  );
}
