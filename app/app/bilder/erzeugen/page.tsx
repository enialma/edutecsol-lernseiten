import Link from "next/link";
import { auth } from "@/auth";
import { PRESETS, normalize } from "@/lib/bildprompt";
import { getAuftragVoll, laufenderAuftrag, letztesBild } from "@/lib/auftraege";
import AuftragAbgleich from "../../AuftragAbgleich";
import { canRefineImages, IMAGE_PROVIDER_LABELS, imageProvidersFor, INFOMANIAK_IMAGE_MODEL, OPENAI_IMAGE_MODEL } from "@/lib/imagegen";
import { isSwissOnly } from "@/lib/users";
import { providersFor } from "@/lib/ai";
import { imageQuotaFor } from "@/lib/quota";
import AppShell from "../../../AppShell";
import Form from "./Form";

export const dynamic = "force-dynamic";

export default async function BildErzeugenPage({ searchParams }: { searchParams: Promise<{ r?: string; von?: string }> }) {
  const session = await auth();
  const { r, von } = await searchParams;
  const userId = Number(session!.user.id);
  // Laufender Bild-Auftrag, letzte Bild-Erzeugung und ?von=<id>: Angaben eines fehlgeschlagenen oder abgebrochenen Versuchs
  const [lauf, letzte] = await Promise.all([laufenderAuftrag(userId, "bild"), letztesBild(userId)]);
  const alt = von && /^\d+$/.test(von) ? await getAuftragVoll(Number(von), userId) : null;
  const altParams = (alt?.params ?? null) as { state?: unknown; quality?: string } | null;
  const vorlage = alt && alt.art === "bild" && (alt.status === "fehler" || alt.status === "abgebrochen") && altParams
    ? { id: alt.id, state: normalize(altParams.state), quality: (altParams.quality === "high" ? "high" : "medium") as "medium" | "high", provider: alt.provider, fehler: alt.fehler }
    : null;
  const quota = await imageQuotaFor(Number(session!.user.id), session!.user.role === "admin");
  const swissOnly = await isSwissOnly(Number(session!.user.id));
  const providers = imageProvidersFor(swissOnly).map((p) => ({
    id: p, label: IMAGE_PROVIDER_LABELS[p], model: p === "openai" ? OPENAI_IMAGE_MODEL : INFOMANIAK_IMAGE_MODEL,
  }));
  const presets = Object.entries(PRESETS).map(([id, p]) => ({ id, label: p.label }));
  return (
    <AppShell active="bilder">
      <AuftragAbgleich bekannt={lauf?.id ?? null} bereich="bild" />
      <nav className="crumb" aria-label="Brotkrumen"><Link href="/app/bilder">Bilder</Link> <span aria-hidden="true">/</span> Neues Bild</nav>
      <header className="page-head tight">
        <div>
          <h1>Bild direkt erzeugen</h1>
          <p>
            Dasselbe Rezept wie im Bildprompt-Generator: erst die Lernaufgabe, dann das Bild beschreiben. Das fertige
            Bild landet in deiner Sammlung, mit Arbeitsauftrag und Kennzeichnung{canRefineImages(swissOnly) ? ", und lässt sich Schritt für Schritt nachbessern" : ""}.
          </p>
          {swissOnly && <p className="swiss-note">Deine Schule nutzt nur KI mit Standort Schweiz (Infomaniak / Flux). Nachbessern ist deshalb ausgeschaltet.</p>}
        </div>
      </header>
      {/* Exakte Zeichnungen (SVG) brauchen nur eine Text-KI; ohne jeden Dienst geht nichts */}
      {providers.length === 0 && providersFor(swissOnly).length === 0 ? (
        <div className="msg err">{swissOnly ? "Der Bilddienst von Infomaniak ist gerade nicht eingerichtet. Bitte info@edutecsol.ch melden." : "Noch kein Bilddienst konfiguriert (OPENAI_API_KEY fehlt)."}</div>
      ) : (
        <Form providers={providers} presets={presets} quota={quota} initial={r ?? null}
          laeuft={lauf ? { id: lauf.id, titel: lauf.titel, fortschritt: lauf.fortschritt, sekunden: lauf.sekunden } : null}
          letzte={letzte ? { id: letzte.id, status: letzte.status, titel: letzte.titel, fehler: letzte.fehler, ergebnis_id: letzte.ergebnis_id } : null}
          vorlage={vorlage} />
      )}
    </AppShell>
  );
}
