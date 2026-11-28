import bcrypt from "bcryptjs";
import { db, ready } from "./db";

async function q(sql: string, params: unknown[] = []) {
  await ready();
  return db().query(sql, params as never[]);
}

export type User = {
  id: number;
  email: string;
  name: string | null;
  role: "user" | "admin";
  active: boolean;
  organisation: string | null;
  institution_id: number | null;
  institution: string | null;
  pending: boolean;
  has_subscription: boolean;
  notes: string | null;
  valid_until: string | null;
  created_at: string;
  last_login_at: string | null;
  last_login_via: string | null;
  has_password: boolean;
  /** Zusatzoption KI-Lerncoach freigeschaltet */
  coach: boolean;
};

const COLS = `id, email, name, role, active, organisation, notes, institution_id, coach,
  (SELECT i.name FROM institutions i WHERE i.id = users.institution_id) AS institution,
  to_char(valid_until, 'YYYY-MM-DD') AS valid_until,
  to_char(created_at, 'YYYY-MM-DD HH24:MI') AS created_at,
  to_char(last_login_at, 'YYYY-MM-DD HH24:MI') AS last_login_at,
  last_login_via, (password_hash IS NOT NULL) AS has_password, pending,
  (payrexx_subscription_id IS NOT NULL) AS has_subscription`;

export function normEmail(e: string) {
  return e.trim().toLowerCase();
}

export function adminEmails(): string[] {
  return (process.env.ADMIN_EMAILS ?? "")
    .split(",")
    .map(normEmail)
    .filter(Boolean);
}

export async function findUserByEmail(email: string): Promise<User | null> {
  const rows = await q(`SELECT ${COLS} FROM users WHERE email = $1`, [normEmail(email)]);
  return (rows[0] as User) ?? null;
}

export async function listUsers(): Promise<User[]> {
  return (await q(`SELECT ${COLS} FROM users ORDER BY created_at DESC`)) as User[];
}

/** Zugang erlaubt? Benutzer muss existieren, aktiv sein und (falls gesetzt) noch gültig. */
export function isAllowed(u: User | null): u is User {
  if (!u || !u.active) return false;
  if (u.valid_until && u.valid_until < new Date().toISOString().slice(0, 10)) return false;
  return true;
}

/** Angaben aus dem Microsoft-Token, die für die Schullizenz geprüft werden. */
export type MsClaims = { upn?: string; tid?: string };

/**
 * Beim Login: Admins aus ADMIN_EMAILS automatisch anlegen, Schullizenz anwenden, Login-Zeit vermerken.
 * Schullizenz nur beim Microsoft-Login und nur, wenn E-Mail und Anmeldename (UPN) dieselbe Schul-Domain haben.
 */
export async function touchLogin(email: string, name: string | null, via: string, ms?: MsClaims): Promise<User | null> {
  const e = normEmail(email);
  let u = await findUserByEmail(e);
  if (!u && adminEmails().includes(e)) {
    await q(
      `INSERT INTO users (email, name, role, active) VALUES ($1, $2, 'admin', TRUE)`,
      [e, name]
    );
    u = await findUserByEmail(e);
  }
  if (ms && via !== "password" && (!u || (u.role !== "admin" && u.active))) {
    const lic = await licenseFor(e, ms);
    if (lic) {
      if (!u) {
        if (await seatsUsed(lic.id) < (lic.license_seats ?? Infinity)) {
          await q(
            `INSERT INTO users (email, name, role, active, institution_id, valid_until, notes)
             VALUES ($1, $2, 'user', TRUE, $3, $4, 'Schullizenz')`,
            [e, name, lic.id, lic.license_until]
          );
        } else {
          console.warn(`Schullizenz ${lic.name}: alle ${lic.license_seats} Plätze belegt, ${e} abgewiesen`);
        }
      } else if (u.institution_id === null || u.institution_id === lic.id) {
        // Bestehendes Konto (z. B. Einzelabo) in die Schule übernehmen und bis Lizenzende verlängern
        await q(
          `UPDATE users SET institution_id = $2,
             valid_until = CASE WHEN valid_until IS NULL THEN NULL ELSE GREATEST(valid_until, $3::date) END
           WHERE id = $1`,
          [u.id, lic.id, lic.license_until]
        );
      }
      u = await findUserByEmail(e);
    }
  }
  if (!isAllowed(u)) return null;
  await q(
    `UPDATE users SET last_login_at = NOW(), last_login_via = $2, name = COALESCE(name, $3) WHERE email = $1`,
    [e, via, name]
  );
  return u;
}

export async function verifyPassword(email: string, password: string): Promise<User | null> {
  const rows = await q(`SELECT password_hash FROM users WHERE email = $1`, [normEmail(email)]);
  const hash = rows[0]?.password_hash as string | undefined;
  if (!hash) return null;
  if (!(await bcrypt.compare(password, hash))) return null;
  return touchLogin(email, null, "password");
}

export async function createUser(input: {
  email: string; name?: string; role?: "user" | "admin"; institutionId?: number | null;
  notes?: string; valid_until?: string; password?: string;
}) {
  const hash = input.password ? await bcrypt.hash(input.password, 10) : null;
  await q(
    `INSERT INTO users (email, name, role, institution_id, notes, valid_until, password_hash)
     VALUES ($1, $2, $3, $4, $5, $6, $7)`,
    [normEmail(input.email), input.name || null, input.role ?? "user", input.institutionId ?? null,
     input.notes || null, input.valid_until || null, hash]
  );
}

export async function setActive(id: number, active: boolean) {
  await q(`UPDATE users SET active = $2 WHERE id = $1`, [id, active]);
}

/** Zusatzoption KI-Lerncoach für eine Lehrperson freischalten oder entziehen. */
export async function setCoachOption(id: number, on: boolean) {
  await q(`UPDATE users SET coach = $2 WHERE id = $1`, [id, on]);
}

export async function setPassword(id: number, password: string) {
  const hash = await bcrypt.hash(password, 10);
  await q(`UPDATE users SET password_hash = $2 WHERE id = $1`, [id, hash]);
}

export async function setInstitution(id: number, institutionId: number | null) {
  await q(`UPDATE users SET institution_id = $2 WHERE id = $1`, [id, institutionId]);
}

// ---------- Institutionen ----------
export type Institution = {
  id: number; name: string; users: number; swiss_only: boolean;
  license_plan: string | null; license_seats: number | null; license_until: string | null;
  domains: string | null; tenant_id: string | null;
};

/** Pakete der Schullizenz (Stand 28.11.2026): Name → Anzahl Lehrpersonen. */
export const LICENSE_PLANS: Record<string, number> = { Start: 15, Klein: 30, Mittel: 80, Gross: 150 };

export async function listInstitutions(): Promise<Institution[]> {
  return (await q(
    `SELECT i.id, i.name, i.swiss_only, i.license_plan, i.license_seats, i.domains, i.tenant_id,
       to_char(i.license_until, 'YYYY-MM-DD') AS license_until,
       COUNT(u.id)::int AS users
     FROM institutions i LEFT JOIN users u ON u.institution_id = i.id
     GROUP BY i.id ORDER BY i.name`
  )) as Institution[];
}

/** Domains bereinigen: «@KBZ-Zug.ch, schule.ch» → «kbz-zug.ch,schule.ch». */
export function normDomains(s: string): string {
  return [...new Set(s.split(/[\s,;]+/).map((d) => d.trim().toLowerCase().replace(/^@/, "")).filter((d) => /^[a-z0-9.-]+\.[a-z]{2,}$/.test(d)))].join(",");
}

/** Gültige Schullizenz zur E-Mail-Domain, nur wenn auch der Microsoft-Anmeldename (UPN) zur Domain gehört. */
async function licenseFor(email: string, ms: MsClaims): Promise<Institution | null> {
  const dom = email.split("@")[1] ?? "";
  const upnDom = normEmail(ms.upn ?? "").split("@")[1] ?? "";
  if (!dom || dom !== upnDom) return null;
  const rows = (await q(
    `SELECT id, name, license_seats, tenant_id, to_char(license_until, 'YYYY-MM-DD') AS license_until
     FROM institutions
     WHERE $1 = ANY(string_to_array(COALESCE(domains, ''), ',')) AND license_until >= CURRENT_DATE
     ORDER BY license_until DESC LIMIT 1`,
    [dom]
  )) as Institution[];
  const lic = rows[0];
  if (!lic) return null;
  if (lic.tenant_id) {
    if (lic.tenant_id !== ms.tid) {
      console.warn(`Schullizenz ${lic.name}: Tenant passt nicht (${ms.tid ?? "keiner"}), ${email} abgewiesen`);
      return null;
    }
  } else if (ms.tid) {
    await q(`UPDATE institutions SET tenant_id = $2 WHERE id = $1 AND tenant_id IS NULL`, [lic.id, ms.tid]);
  }
  return lic;
}

/** Belegte Plätze: aktive, noch gültige Lehrpersonen-Konten der Institution. */
async function seatsUsed(institutionId: number): Promise<number> {
  const rows = await q(
    `SELECT COUNT(*)::int AS n FROM users WHERE institution_id = $1 AND active AND role <> 'admin'
       AND (valid_until IS NULL OR valid_until >= CURRENT_DATE)`,
    [institutionId]
  );
  return Number(rows[0]?.n ?? 0);
}

/**
 * Schullizenz setzen oder ändern. Bei Verlängerung werden befristete Konten der Schule mitverlängert.
 * Leeres Ablaufdatum = keine Lizenz (bestehende Konten behalten ihr Datum).
 */
export async function setLicense(id: number, v: { plan: string; seats: number | null; until: string | null; domains: string }) {
  const plan = v.plan || null;
  const seats = v.seats ?? (plan ? LICENSE_PLANS[plan] ?? null : null);
  await q(
    `UPDATE institutions SET license_plan = $2, license_seats = $3, license_until = $4, domains = $5 WHERE id = $1`,
    [id, plan, seats, v.until || null, normDomains(v.domains) || null]
  );
  if (v.until) {
    await q(
      `UPDATE users SET valid_until = $2 WHERE institution_id = $1 AND role <> 'admin'
         AND valid_until IS NOT NULL AND valid_until < $2::date`,
      [id, v.until]
    );
  }
}

/** Gültige Schullizenz des Kontos (Name der Schule, Ablaufdatum) oder null. */
export async function schoolLicenseOf(userId: number): Promise<{ name: string; until: string } | null> {
  const rows = await q(
    `SELECT i.name, to_char(i.license_until, 'DD.MM.YYYY') AS until FROM users u JOIN institutions i ON i.id = u.institution_id
     WHERE u.id = $1 AND i.license_until >= CURRENT_DATE`,
    [userId]
  );
  return rows[0] ? { name: String(rows[0].name), until: String(rows[0].until) } : null;
}

/** Gemerkten Microsoft-Tenant zurücksetzen (z. B. wenn die Schule den Tenant wechselt). */
export async function resetTenant(id: number) {
  await q(`UPDATE institutions SET tenant_id = NULL WHERE id = $1`, [id]);
}

/** Schulmodus «KI nur Schweiz»: gilt für alle Konten der Institution. Ohne Institution: false. */
export async function isSwissOnly(userId: number): Promise<boolean> {
  const rows = await q(`SELECT i.swiss_only FROM users u JOIN institutions i ON i.id = u.institution_id WHERE u.id = $1`, [userId]);
  return rows[0]?.swiss_only === true;
}

export async function setSwissOnly(id: number, on: boolean) {
  await q(`UPDATE institutions SET swiss_only = $2 WHERE id = $1`, [id, on]);
}

export async function getInstitutionOf(userId: number): Promise<string | null> {
  const rows = await q(`SELECT i.name FROM users u JOIN institutions i ON i.id = u.institution_id WHERE u.id = $1`, [userId]);
  return (rows[0]?.name as string) ?? null;
}

export async function createInstitution(name: string) {
  await q(`INSERT INTO institutions (name) VALUES ($1) ON CONFLICT DO NOTHING`, [name]);
}

export async function renameInstitution(id: number, name: string) {
  await q(`UPDATE institutions SET name = $2 WHERE id = $1`, [id, name]);
}

/** Löschen löst die Zuordnung der Konten; für die Schule freigegebene Seiten sieht danach nur noch die Autorin. */
export async function deleteInstitution(id: number) {
  await q(`DELETE FROM institutions WHERE id = $1`, [id]);
}

export async function deleteUser(id: number) {
  await q(`DELETE FROM users WHERE id = $1`, [id]);
}
