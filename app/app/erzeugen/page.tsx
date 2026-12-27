import { DEFAULT_MODELS, PROVIDER_LABELS, providersFor } from "@/lib/ai";
import { isSwissOnly } from "@/lib/users";
import { auth } from "@/auth";
import { PRESETS } from "@/lib/prompt";
import { hasSchoolLicense, quotaFor } from "@/lib/quota";
import { getImageMeta, listImages, type ImageMeta } from "@/lib/images";
import AppShell from "../../AppShell";
import Form from "./Form";
import { SCHRITTE_DESIGNS } from "@/lib/designs";
import { getAuftragVoll, laufenderAuftrag, letzteErzeugung } from "@/lib/auftraege";
import AuftragAbgleich from "../AuftragAbgleich";
import { getGespraech } from "@/lib/assistent";

export const dynamic = "force-dynamic";

export default async function ErzeugenPage({ searchParams }: { searchParams: Promise<{ bild?: string; typ?: string; von?: string; entwurf?: string; thema?: string }> }) {
  const session = await auth();
  const { bild, typ, von, entwurf: ausGespraech, thema } = await searchParams;
  const isAdmin = session!.user.role === "admin";
  const eigene = await listImages(Number(session!.user.id), "mine");
  // «In eine Lernseite einbauen» von einem fremden Bild (nur Admins dürfen das): dieses Bild zusätzlich anbieten
  const vorgewaehlt = bild && /^\d+$/.test(bild) && !eigene.some((b) => b.id === Number(bild)) && isAdmin
    ? await getImageMeta(Number(bild), Number(session!.user.id), true)
    : null;
  const bildEintrag = (b: ImageMeta) => ({
    id: b.id, title: b.title + (b.instruction ? " (Variante)" : ""), svg: b.mime === "image/svg+xml", v: b.fassung_id ?? 0, datum: b.created_at.slice(0, 10),
  });
  const bilder = [...(vorgewaehlt ? [vorgewaehlt] : []), ...eigene].map(bildEintrag);
  const quota = await quotaFor(Number(session!.user.id), session!.user.role === "admin");
  const swissOnly = await isSwissOnly(Number(session!.user.id));
  // Schullizenz: Infomaniak (Schweiz) zuerst, damit es die Vorauswahl ist
  const schule = session!.user.role !== "admin" && (await hasSchoolLicense(Number(session!.user.id)));
  const reihe = providersFor(swissOnly).sort((a, b) => (schule ? Number(b === "infomaniak") - Number(a === "infomaniak") : 0));
  const providers = reihe.map((p) => ({
    id: p,
    label: PROVIDER_LABELS[p],
    model: DEFAULT_MODELS[p],
    used: quota[p].used,
    limit: quota[p].limit,
  }));
  const presets = Object.entries(PRESETS).map(([id, p]) => ({ id, ...p }));
  // Pro Person läuft höchstens ein Auftrag im Hintergrund; dann ist «Erzeugen» gesperrt
  const userId = Number(session!.user.id);
  const [lauf, letzte] = await Promise.all([laufenderAuftrag(userId), letzteErzeugung(userId)]);
  // ?von=<id>: Angaben einer fehlgeschlagenen Erzeugung übernehmen (Material bleibt beim Auftrag; Text aus dem Textfeld kommt zurück ins Feld)
  const alt = von && /^\d+$/.test(von) ? await getAuftragVoll(Number(von), userId) : null;
  const vorlage = alt && alt.art === "erzeugen" && (alt.status === "fehler" || alt.status === "abgebrochen") && alt.params
    ? {
        id: alt.id, params: alt.params, provider: alt.provider, design: alt.design, modell: alt.modell, fehler: alt.fehler,
        dateiName: alt.material && alt.material_name ? alt.material_name : null,
        dateiZeichen: alt.material && alt.material_name ? alt.material.length : 0,
        text: alt.material && !alt.material_name ? alt.material : "",
      }
    : null;
  // ?entwurf=<Gespräch>: Entwurf aus dem Assistenten (nur aus eigenen Gesprächen)
  const entwurf = !vorlage && ausGespraech && /^\d+$/.test(ausGespraech) ? (await getGespraech(Number(ausGespraech), userId))?.entwurf ?? null : null;
  return (
    <>
      <AppShell active="neu">
          <AuftragAbgleich bekannt={lauf?.id ?? null} />
          <header className="page-head tight">
            <div>
              <h1>Neue Seite erzeugen</h1>
              <p>Material geben, wählen, was entsteht, einstellen, erzeugen. Die Seite entsteht im Hintergrund und liegt danach in deiner Sammlung.</p>
              {swissOnly && <p className="swiss-note">Deine Schule nutzt nur KI mit Standort Schweiz (Infomaniak).</p>}
            </div>
          </header>
          {ausGespraech && !vorlage && !entwurf && <div className="msg err" role="status">Diesen Entwurf gibt es nicht mehr. Öffne das Gespräch im Assistenten und erstelle ihn neu.</div>}
          {providers.length === 0 ? (
            <div className="msg err">{swissOnly ? "Infomaniak ist gerade nicht eingerichtet. Bitte info@edutecsol.ch melden." : "Noch kein KI-Anbieter konfiguriert (ANTHROPIC_API_KEY, OPENAI_API_KEY oder INFOMANIAK_TOKEN fehlt)."}</div>
          ) : (
            <Form providers={providers} presets={presets} bilder={bilder} initialBild={bild ? Number(bild) : 0} initialTyp={typ} initialThema={typeof thema === "string" ? thema.trim().slice(0, 200) : ""} isAdmin={isAdmin} designs={SCHRITTE_DESIGNS}
              laeuft={lauf ? { id: lauf.id, titel: lauf.titel, fortschritt: lauf.fortschritt, sekunden: lauf.sekunden } : null}
              letzte={letzte ? { id: letzte.id, status: letzte.status, titel: letzte.titel, fehler: letzte.fehler, page_id: letzte.page_id } : null}
              vorlage={vorlage} entwurf={entwurf} />
          )}
              </AppShell>
    </>
  );
}
