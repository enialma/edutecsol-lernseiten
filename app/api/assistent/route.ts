// Assistent: eine Antwort auf die Nachricht einer angemeldeten Lehrperson. Der Verlauf kommt aus der Datenbank, nicht vom
// Browser. KI nur über Infomaniak (Schweiz). Das Monatslimit wird vor dem Aufruf reserviert, Fehlversuche zählen nicht.
import { auth } from "@/auth";
import { providerReady } from "@/lib/ai";
import { frageInfomaniak } from "@/lib/assistent-ki";
import {
  ASSISTENT_MODELL, assistentQuotaFor, assistentSystemPrompt, getGespraech, gibZurueck, istBot, LIMIT_ASSISTENT, MAX_ANTWORT_TOKENS,
  reserviere, saubereAntwort, speichere, verlaufFuerKi, zaehleTokens,
} from "@/lib/assistent";
import { MAX_NACHRICHTEN, MAX_ZEICHEN } from "@/lib/assistenten";
import { rateLimited } from "@/lib/coach";
import { findUserByEmail, isAllowed } from "@/lib/users";

export const runtime = "nodejs";
export const maxDuration = 120;
export const dynamic = "force-dynamic";

/** Vor maxDuration selbst abbrechen, damit die reservierte Nachricht zurückgegeben wird. */
const ZEITLIMIT_MS = 100_000;

const json = (data: unknown, status = 200) => Response.json(data, { status, headers: { "Cache-Control": "no-store" } });

export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user?.id || !session.user.email) return json({ error: "Du bist nicht mehr angemeldet. Lade die Seite neu und melde dich an." }, 401);
  // Die Sitzung gilt bis zu 14 Tage: gesperrte oder abgelaufene Konten hier nochmals prüfen
  const konto = await findUserByEmail(session.user.email);
  if (!isAllowed(konto) || konto.id !== Number(session.user.id)) return json({ error: "Dein Zugang ist nicht mehr aktiv." }, 403);
  const isAdmin = konto.role === "admin";

  let body: { bot?: unknown; gespraech?: unknown; text?: unknown } | null;
  try { body = await req.json(); } catch { body = null; }
  if (!body || typeof body !== "object") return json({ error: "Ungültige Anfrage." }, 400);
  const text = typeof body.text === "string" ? body.text.replace(/\u0000/g, "").trim() : "";
  if (!text) return json({ error: "Schreib zuerst eine Nachricht." }, 400);
  if (text.length > MAX_ZEICHEN) return json({ error: `Deine Nachricht ist zu lang (${text.length} Zeichen, höchstens ${MAX_ZEICHEN}).` }, 400);

  const gespraechId = body.gespraech == null ? null : Number(body.gespraech);
  const alt = gespraechId === null ? null : await getGespraech(gespraechId, konto.id);
  if (gespraechId !== null && !alt) return json({ error: "Dieses Gespräch gibt es nicht mehr. Beginne ein neues." }, 404);
  const bot = alt ? alt.bot : body.bot;
  if (!istBot(bot)) return json({ error: "Diesen Assistenten gibt es nicht." }, 400);
  if (alt && alt.nachrichten.length + 2 > MAX_NACHRICHTEN) return json({ error: "Dieses Gespräch ist voll. Beginne ein neues." }, 409);

  if (!providerReady("infomaniak")) return json({ error: "Die KI ist gerade nicht eingerichtet. Bitte info@edutecsol.ch melden." }, 503);
  if (rateLimited(`assistent:${konto.id}`, 60)) return json({ error: "Kurze Pause: Du hast in der letzten Stunde sehr viele Nachrichten gesendet. Versuch es später nochmals." }, 429);
  const monat = await reserviere(konto.id, isAdmin);
  if (!monat) return json({ error: `Du hast deine ${LIMIT_ASSISTENT} Nachrichten für diesen Monat gebraucht. Am Monatsersten geht es weiter.` }, 429);

  try {
    // Ohne req.signal: Wer die Seite verlässt, findet die Antwort später im gespeicherten Gespräch
    const r = await frageInfomaniak({
      system: assistentSystemPrompt(bot), messages: verlaufFuerKi(alt?.nachrichten ?? [], text),
      maxTokens: MAX_ANTWORT_TOKENS, model: ASSISTENT_MODELL, signal: AbortSignal.timeout(ZEITLIMIT_MS),
    });
    const antwort = saubereAntwort(r.text);
    if (!antwort) throw new Error(`leere Antwort (${r.outputTokens} Tokens${r.gekuerzt ? ", Budget aufgebraucht" : ""})`);
    const id = await speichere({ id: gespraechId, userId: konto.id, bot, frage: text, antwort });
    await zaehleTokens(konto.id, monat, r.inputTokens, r.outputTokens).catch(() => {});
    if (!id) return json({ error: "Dieses Gespräch wurde inzwischen gelöscht." }, 404);
    const quota = await assistentQuotaFor(konto.id, isAdmin).catch(() => null);
    return json({ gespraech: id, antwort, gekuerzt: r.gekuerzt, rest: quota && quota.limit !== null ? Math.max(0, quota.limit - quota.used) : null });
  } catch (e) {
    await gibZurueck(konto.id, monat).catch(() => {});
    // Nur die Fehlermeldung ins Protokoll, keine Inhalte des Gesprächs
    console.error("assistent fehlgeschlagen", e instanceof Error ? e.message.slice(0, 300) : "unbekannt");
    const zeit = e instanceof Error && e.name === "TimeoutError";
    return json({ error: zeit ? "Die Antwort hat zu lange gedauert. Versuch es nochmals. Diese Nachricht zählt nicht." : "Der Assistent ist gerade nicht erreichbar. Versuch es in einer Minute nochmals. Diese Nachricht zählt nicht." }, 502);
  }
}
