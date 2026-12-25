// Assistent: aus einem eigenen Gespräch den Entwurf einer Lernseite ableiten. Zählt als eine Nachricht, nicht als Seite.
// Der Entwurf liegt beim Gespräch und wird mit ihm gelöscht; ein bestehender Entwurf wird ohne neuen KI-Aufruf geliefert.
import { auth } from "@/auth";
import { providerReady } from "@/lib/ai";
import { frageInfomaniak } from "@/lib/assistent-ki";
import {
  ASSISTENT_MODELL, assistentQuotaFor, ENTWURF_FRAGE, ENTWURF_PROMPT, getGespraech, gibZurueck, LIMIT_ASSISTENT,
  reserviere, saubereAntwort, speichereEntwurf, verlaufFuerKi, zaehleTokens,
} from "@/lib/assistent";
import { botVon } from "@/lib/assistenten";
import { rateLimited } from "@/lib/coach";
import { leseEntwurf } from "@/lib/entwurf";
import { findUserByEmail, isAllowed } from "@/lib/users";

export const runtime = "nodejs";
export const maxDuration = 120;
export const dynamic = "force-dynamic";

const json = (data: unknown, status = 200) => Response.json(data, { status, headers: { "Cache-Control": "no-store" } });

export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user?.id || !session.user.email) return json({ error: "Du bist nicht mehr angemeldet. Lade die Seite neu und melde dich an." }, 401);
  const konto = await findUserByEmail(session.user.email);
  if (!isAllowed(konto) || konto.id !== Number(session.user.id)) return json({ error: "Dein Zugang ist nicht mehr aktiv." }, 403);
  const isAdmin = konto.role === "admin";

  const body = (await req.json().catch(() => null)) as { gespraech?: unknown } | null;
  const g = body?.gespraech == null ? null : await getGespraech(Number(body.gespraech), konto.id);
  if (!g) return json({ error: "Dieses Gespräch gibt es nicht mehr. Beginne ein neues." }, 404);
  if (!botVon(g.bot)?.lernseite || !g.nachrichten.length) return json({ error: "Aus diesem Gespräch lässt sich keine Lernseite machen." }, 400);
  if (g.entwurf) return json({ entwurf: g.entwurf });

  if (!providerReady("infomaniak")) return json({ error: "Die KI ist gerade nicht eingerichtet. Bitte info@edutecsol.ch melden." }, 503);
  if (rateLimited(`assistent:${konto.id}`, 60)) return json({ error: "Kurze Pause: Du hast in der letzten Stunde sehr viele Nachrichten gesendet. Versuch es später nochmals." }, 429);
  const monat = await reserviere(konto.id, isAdmin);
  if (!monat) return json({ error: `Du hast deine ${LIMIT_ASSISTENT} Nachrichten für diesen Monat gebraucht. Am Monatsersten geht es weiter.` }, 429);

  try {
    const r = await frageInfomaniak({
      system: ENTWURF_PROMPT, messages: verlaufFuerKi(g.nachrichten, ENTWURF_FRAGE),
      maxTokens: 1200, model: ASSISTENT_MODELL, signal: AbortSignal.timeout(100_000),
    });
    const entwurf = leseEntwurf(saubereAntwort(r.text));
    if (!entwurf) throw new Error(`Entwurf unvollständig (${r.outputTokens} Tokens)`);
    const ok = await speichereEntwurf(g.id, konto.id, entwurf);
    await zaehleTokens(konto.id, monat, r.inputTokens, r.outputTokens).catch(() => {});
    if (!ok) return json({ error: "Dieses Gespräch wurde inzwischen gelöscht." }, 404);
    const quota = await assistentQuotaFor(konto.id, isAdmin).catch(() => null);
    return json({ entwurf, rest: quota && quota.limit !== null ? Math.max(0, quota.limit - quota.used) : null });
  } catch (e) {
    await gibZurueck(konto.id, monat).catch(() => {});
    // Nur die Fehlermeldung ins Protokoll, keine Inhalte des Gesprächs
    console.error("entwurf fehlgeschlagen", e instanceof Error ? e.message.slice(0, 300) : "unbekannt");
    return json({ error: "Der Entwurf hat nicht geklappt. Versuch es nochmals. Dieser Versuch zählt nicht." }, 502);
  }
}
