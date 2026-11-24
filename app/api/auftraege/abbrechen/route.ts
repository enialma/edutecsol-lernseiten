// Laufenden Auftrag abbrechen (Knopf «Abbrechen» neben dem Ladekreis). Der Auftrag wird sofort als abgebrochen markiert;
// der Lauf im Hintergrund merkt es innert Sekunden, bricht den KI-Aufruf ab und speichert nichts.
// Kontingent: abgebrochene Erzeugungen zählen nach Laufzeit (ab 2 Minuten 0.5, über 3 Minuten 1), Nachbesserungen nicht.
import { auth } from "@/auth";
import { abbrechen } from "@/lib/auftraege";
import { abbruchKosten } from "@/lib/kontingent";
import { logGeneration } from "@/lib/quota";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user?.id) return new Response("Nicht angemeldet.", { status: 401 });
  const body = (await req.json().catch(() => ({}))) as { id?: unknown };
  const id = Number(body.id);
  if (!Number.isInteger(id) || id <= 0) return new Response("Ungültiger Auftrag.", { status: 400 });

  const r = await abbrechen(id, Number(session.user.id), session.user.role === "admin");
  if (r.ergebnis !== "abgebrochen") return Response.json({ ergebnis: r.ergebnis });
  const kosten = r.art === "erzeugen" ? abbruchKosten(r.sekunden) : 0;
  // Anteil am Kontingent der Person, der der Auftrag gehört (Tokens kennt erst der Lauf; er protokolliert sie, ohne zu zählen)
  if (kosten > 0) await logGeneration({ userId: r.userId, provider: r.provider, inputTokens: 0, outputTokens: 0, ok: false, zehntel: Math.round(kosten * 10) });
  return Response.json({ ergebnis: "abgebrochen", kosten });
}
