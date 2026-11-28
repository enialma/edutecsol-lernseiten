// Payrexx-Anbindung für das Einzelpersonen-Abo – bewusst ohne SDK, nur die drei benötigten REST-Aufrufe.
import { createHash, timingSafeEqual } from "node:crypto";

/** Abo-Varianten: Basis oder mit Zusatzoption KI-Lerncoach (month_coach / year_coach). */
export type Plan = "month" | "year" | "month_coach" | "year_coach";
export const PLANS: readonly Plan[] = ["month", "year", "month_coach", "year_coach"];
export const isYearly = (p: Plan) => p === "year" || p === "year_coach";
export const hasCoach = (p: Plan) => p === "month_coach" || p === "year_coach";

// Preise in Rappen, inklusive MWST; Coach-Varianten über Umgebungsvariablen anpassbar
const rp = (v: string | undefined, fallback: number) => (v && /^\d+$/.test(v) ? Number(v) : fallback);
// Einführungspreise für Bestellungen bis 31.1.2027, ab 1.2.2027 reguläre Preise (Entscheid 28.11.2026).
// Laufende Abos behalten den Betrag, mit dem sie bei Payrexx angelegt wurden.
export const INTRO_BIS = "2027-01-31";
const PREISE_EINFUEHRUNG: Record<Plan, number> = {
  month: 800, year: 6000,
  month_coach: rp(process.env.PRICE_MONTH_COACH, 1200),
  year_coach: rp(process.env.PRICE_YEAR_COACH, 9000),
};
const PREISE_REGULAER: Record<Plan, number> = {
  month: rp(process.env.PRICE_MONTH_REGULAR, 1000), year: rp(process.env.PRICE_YEAR_REGULAR, 9600),
  month_coach: rp(process.env.PRICE_MONTH_COACH_REGULAR, 1400),
  year_coach: rp(process.env.PRICE_YEAR_COACH_REGULAR, 12600),
};
/** Gelten heute (Schweizer Zeit) noch die Einführungspreise? */
export function isIntro(d: Date = new Date()): boolean {
  return d.toLocaleDateString("en-CA", { timeZone: "Europe/Zurich" }) <= INTRO_BIS;
}
/** Aktueller Preis in Rappen. */
export function amountOf(plan: Plan): number {
  return (isIntro() ? PREISE_EINFUEHRUNG : PREISE_REGULAER)[plan];
}
export const CHF = (plan: Plan) => `CHF ${Math.round(amountOf(plan) / 100)}`;
/** Regulärer Preis ab 1.2.2027 (für den Hinweis während der Einführungszeit). */
export const CHF_REGULAER = (plan: Plan) => `CHF ${Math.round(PREISE_REGULAER[plan] / 100)}`;
const INTERVAL: Record<Plan, string> = { month: "P1M", year: "P1Y", month_coach: "P1M", year_coach: "P1Y" };
const PURPOSE: Record<Plan, string> = {
  month: "EDUTECSOL Lernwege – Monatsabo", year: "EDUTECSOL Lernwege – Jahresabo",
  month_coach: "EDUTECSOL Lernwege – Monatsabo mit Lerncoach", year_coach: "EDUTECSOL Lernwege – Jahresabo mit Lerncoach",
};

export function payrexxReady() {
  return !!(process.env.PAYREXX_INSTANCE && process.env.PAYREXX_API_KEY && process.env.PAYREXX_WEBHOOK_KEY);
}

async function call(method: "GET" | "POST" | "DELETE", path: string, params?: Record<string, string>) {
  const res = await fetch(`https://api.payrexx.com/v1.0/${path}/?instance=${encodeURIComponent(process.env.PAYREXX_INSTANCE ?? "")}`, {
    method,
    headers: { "X-API-KEY": process.env.PAYREXX_API_KEY ?? "", "Content-Type": "application/x-www-form-urlencoded" },
    body: params ? new URLSearchParams(params).toString() : undefined,
  });
  const data = await res.json().catch(() => null);
  if (!res.ok || data?.status !== "success") throw new Error(`Payrexx: ${data?.message ?? res.status}`);
  return data;
}

/** Referenz auf der Zahlung: verbindet sie mit dem Konto und der gewählten Laufzeit. */
const CODE: Record<Plan, string> = { month: "m", year: "y", month_coach: "mc", year_coach: "yc" };
const reference = (userId: number, plan: Plan) => `lw-${userId}-${CODE[plan]}`;

export function parseReference(ref: unknown): { userId: number; plan: Plan } | null {
  const m = /^lw-(\d+)-(mc|yc|m|y)$/.exec(String(ref ?? ""));
  if (!m) return null;
  const plan = (Object.keys(CODE) as Plan[]).find((p) => CODE[p] === m[2]) ?? "year";
  return { userId: Number(m[1]), plan };
}

/** Plan aus dem bezahlten Betrag ableiten (Verlängerungen tragen keine Referenz). */
export function planByAmount(amount: number): Plan {
  // Beide Preislisten prüfen: Abos zum Einführungspreis verlängern sich auch nach dem 31.1.2027 zum alten Betrag
  const exact = PLANS.find((p) => PREISE_EINFUEHRUNG[p] === amount) ?? PLANS.find((p) => PREISE_REGULAER[p] === amount);
  if (exact) return exact;
  return amount >= PREISE_EINFUEHRUNG.year ? "year" : "month";
}

/** Bezahlseite für ein Abo; gibt die Adresse zurück, auf die weitergeleitet wird. */
export async function createCheckout(a: { userId: number; email: string; plan: Plan; origin: string }): Promise<string> {
  const p: Record<string, string> = {
    amount: String(amountOf(a.plan)),
    currency: "CHF",
    // Schweizer MWST, im Betrag enthalten; erscheint auf dem Beleg
    vatRate: process.env.PAYREXX_VAT_RATE ?? "8.1",
    purpose: PURPOSE[a.plan],
    referenceId: reference(a.userId, a.plan),
    "fields[email][value]": a.email,
    language: "de",
    successRedirectUrl: `${a.origin}/zugang?status=danke`,
    failedRedirectUrl: `${a.origin}/zugang?status=abgebrochen`,
    cancelRedirectUrl: `${a.origin}/zugang?status=abgebrochen`,
    // Abo mit automatischer Verlängerung um die gewählte Laufzeit
    subscriptionState: "1",
    subscriptionInterval: INTERVAL[a.plan],
    subscriptionPeriod: INTERVAL[a.plan],
    subscriptionCancellationInterval: "P1D",
  };
  return (await call("POST", "Gateway", p)).data[0].link as string;
}

export type Transaction = { status: string; amount: number; referenceId: string | null; subscriptionId: string | null; validUntil: string | null };

/** Zahlung bei Payrexx nachschlagen – der Webhook-Inhalt selbst wird nicht als Beleg verwendet. */
export async function getTransaction(id: string): Promise<Transaction | null> {
  const t = (await call("GET", `Transaction/${encodeURIComponent(id)}`)).data?.[0];
  if (!t) return null;
  const s = t.subscription ?? null;
  return {
    status: String(t.status ?? ""),
    amount: Number(t.amount ?? 0),
    referenceId: t.referenceId ? String(t.referenceId) : null,
    subscriptionId: s?.id ? String(s.id) : null,
    validUntil: (s?.valid_until ?? s?.validUntil ?? null) as string | null,
  };
}

/**
 * Ende der bezahlten Periode (Unix-Sekunden): das «gültig bis» von Payrexx, wenn es in der Zukunft liegt,
 * sonst ab heute um die Laufzeit gerechnet.
 */
export function periodEnd(validUntil: string | null, plan: Plan): number {
  const given = validUntil ? Date.parse(validUntil) : NaN;
  if (given > Date.now()) return Math.floor(given / 1000);
  const d = new Date();
  if (!isYearly(plan)) d.setMonth(d.getMonth() + 1);
  else d.setFullYear(d.getFullYear() + 1);
  return Math.floor(d.getTime() / 1000);
}

/** Abo beenden: Es wird nicht mehr abgebucht, der bezahlte Zugang läuft aus. */
export async function cancelSubscription(subscriptionId: string) {
  await call("DELETE", `Subscription/${encodeURIComponent(subscriptionId)}`);
}

/** Payrexx signiert Webhooks nicht – der geheime Schlüssel steht deshalb in der Webhook-Adresse (?key=…). */
export function webhookKeyOk(key: string | null): boolean {
  const secret = process.env.PAYREXX_WEBHOOK_KEY;
  if (!secret || !key) return false;
  const h = (s: string) => createHash("sha256").update(s).digest();
  return timingSafeEqual(h(key), h(secret));
}
