// KI-Aufruf des Assistenten: nur Infomaniak (Schweiz), ohne Streaming, ohne Denkmodus. Nur auf dem Server verwenden.
// Eigener Aufruf statt chat() aus lib/ai.ts: Qwen «denkt» sonst zuerst und verbraucht dabei das Antwortbudget,
// die Antwort bleibt dann leer. chat() bleibt unverändert, weil es auch der Lerncoach nutzt.
import { INFOMANIAK_MODEL, type ChatMsg } from "./ai";

/** Budget, falls ein Modell den Schalter nicht kennt und doch zuerst denkt. */
const TOKENS_MIT_DENKEN = 6000;

export type KiAntwort = { text: string; gekuerzt: boolean; inputTokens: number; outputTokens: number };

export async function frageInfomaniak(v: { system: string; messages: ChatMsg[]; maxTokens: number; signal: AbortSignal; model?: string }): Promise<KiAntwort> {
  const senden = (ohneDenken: boolean) =>
    fetch(`https://api.infomaniak.com/2/ai/${process.env.INFOMANIAK_PRODUCT_ID}/openai/v1/chat/completions`, {
      method: "POST",
      signal: v.signal,
      headers: { Authorization: `Bearer ${process.env.INFOMANIAK_TOKEN}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: v.model || INFOMANIAK_MODEL,
        max_tokens: ohneDenken ? v.maxTokens : TOKENS_MIT_DENKEN,
        temperature: 0.5,
        messages: [{ role: "system", content: v.system }, ...v.messages],
        ...(ohneDenken ? { chat_template_kwargs: { enable_thinking: false } } : {}),
      }),
    });
  let res = await senden(true);
  // Modell ohne diesen Schalter: einmal ohne versuchen
  if (res.status === 400 || res.status === 422) res = await senden(false);
  // Nur der Status, nicht der Antworttext: er könnte Teile des Gesprächs enthalten und landet im Protokoll
  if (!res.ok) throw new Error(`Infomaniak antwortet mit ${res.status}`);
  const j = await res.json();
  const wahl = j.choices?.[0];
  return {
    text: wahl?.message?.content ?? "",
    gekuerzt: wahl?.finish_reason === "length",
    inputTokens: j.usage?.prompt_tokens ?? 0,
    outputTokens: j.usage?.completion_tokens ?? 0,
  };
}
