import { neon } from "@neondatabase/serverless";

export function db() {
  // Preview-Deployments (Testplattform) nutzen eine eigene Datenbank, wenn PREVIEW_DATABASE_URL gesetzt ist;
  // Production bleibt immer auf DATABASE_URL (von der Neon-Integration verwaltet).
  const url = (process.env.VERCEL_ENV === "preview" && process.env.PREVIEW_DATABASE_URL) || process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL ist nicht gesetzt.");
  return neon(url);
}

/** Für die Anzeige in der App: läuft diese Instanz gegen die Test-Datenbank? */
export const IS_PREVIEW_DB = !!(process.env.VERCEL_ENV === "preview" && process.env.PREVIEW_DATABASE_URL);

// Tabellen beim ersten Zugriff anlegen (idempotent), damit kein manueller Migrationsschritt nötig ist.
const SCHEMA = `CREATE TABLE IF NOT EXISTS users (
  id            SERIAL PRIMARY KEY,
  email         TEXT NOT NULL UNIQUE,
  name          TEXT,
  password_hash TEXT,
  role          TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user','admin')),
  active        BOOLEAN NOT NULL DEFAULT TRUE,
  organisation  TEXT,
  notes         TEXT,
  valid_until   DATE,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_login_at TIMESTAMPTZ,
  last_login_via TEXT
)`;

const SCHEMA_PAGES = `CREATE TABLE IF NOT EXISTS pages (
  id            SERIAL PRIMARY KEY,
  user_id       INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title         TEXT NOT NULL,
  fach          TEXT,
  stufe         TEXT,
  thema         TEXT,
  params        JSONB NOT NULL DEFAULT '{}'::jsonb,
  material_name TEXT,
  provider      TEXT NOT NULL,
  model         TEXT,
  input_tokens  INTEGER NOT NULL DEFAULT 0,
  output_tokens INTEGER NOT NULL DEFAULT 0,
  duration_ms   INTEGER,
  html          TEXT NOT NULL,
  notiz         TEXT,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
)`;

let readyPromise: Promise<void> | null = null;
export function ready(): Promise<void> {
  if (!readyPromise) {
    readyPromise = (async () => {
      const sql = db();
      await sql.query(SCHEMA);
      await sql.query(SCHEMA_PAGES);
      await sql.query(`ALTER TABLE pages ADD COLUMN IF NOT EXISTS share_token TEXT UNIQUE`);
      await sql.query(`ALTER TABLE pages ADD COLUMN IF NOT EXISTS pool BOOLEAN NOT NULL DEFAULT FALSE`);
      await sql.query(`ALTER TABLE pages ADD COLUMN IF NOT EXISTS copied_from INTEGER`);
      // Institutionen: Lernseiten lassen sich nur für die eigene Schule freigeben (pages.school)
      await sql.query(`CREATE TABLE IF NOT EXISTS institutions (
        id         SERIAL PRIMARY KEY,
        name       TEXT NOT NULL UNIQUE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )`);
      await sql.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS institution_id INTEGER REFERENCES institutions(id) ON DELETE SET NULL`);
      await sql.query(`ALTER TABLE pages ADD COLUMN IF NOT EXISTS school BOOLEAN NOT NULL DEFAULT FALSE`);
      // Schulmodus «KI nur Schweiz»: Konten dieser Institution nutzen nur Infomaniak (Text, Bild, Coach)
      await sql.query(`ALTER TABLE institutions ADD COLUMN IF NOT EXISTS swiss_only BOOLEAN NOT NULL DEFAULT FALSE`);
      // Schullizenz: Lehrpersonen mit Schul-Domain erhalten beim Microsoft-Login automatisch Zugang (bis license_until, max. license_seats)
      await sql.query(`ALTER TABLE institutions ADD COLUMN IF NOT EXISTS license_plan TEXT`);
      await sql.query(`ALTER TABLE institutions ADD COLUMN IF NOT EXISTS license_seats INTEGER`);
      await sql.query(`ALTER TABLE institutions ADD COLUMN IF NOT EXISTS license_until DATE`);
      await sql.query(`ALTER TABLE institutions ADD COLUMN IF NOT EXISTS domains TEXT`);
      // Microsoft-Tenant der Schule; wird beim ersten Login über die Lizenz gemerkt und danach verlangt
      await sql.query(`ALTER TABLE institutions ADD COLUMN IF NOT EXISTS tenant_id TEXT`);
      // Einmalig: bisherige Freitext-Einträge «Schule / Organisation» als Institutionen übernehmen
      const has = await sql.query(`SELECT 1 FROM institutions LIMIT 1`);
      if (has.length === 0) {
        await sql.query(`INSERT INTO institutions (name) SELECT DISTINCT btrim(organisation) FROM users WHERE btrim(COALESCE(organisation,'')) <> '' ON CONFLICT DO NOTHING`);
        await sql.query(`UPDATE users u SET institution_id = i.id FROM institutions i WHERE u.institution_id IS NULL AND btrim(u.organisation) = i.name`);
      }
      // Abo für Einzelpersonen: vorgemerkte Konten sind bis zur ersten Zahlung inaktiv
      await sql.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS pending BOOLEAN NOT NULL DEFAULT FALSE`);
      await sql.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS stripe_customer_id TEXT`);
      await sql.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS stripe_subscription_id TEXT`);
      // Zahlungsanbieter ist seit 04.10.2026 Payrexx; die stripe_-Spalten bleiben ungenutzt stehen
      await sql.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS payrexx_subscription_id TEXT`);
      // Protokoll der KI-Erzeugungen für Kontingent und Nutzung; einmalig aus den bestehenden Seiten befüllt
      await sql.query(`CREATE TABLE IF NOT EXISTS generations (
        id            SERIAL PRIMARY KEY,
        user_id       INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        provider      TEXT NOT NULL,
        model         TEXT,
        input_tokens  INTEGER NOT NULL DEFAULT 0,
        output_tokens INTEGER NOT NULL DEFAULT 0,
        ok            BOOLEAN NOT NULL DEFAULT TRUE,
        created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )`);
      await sql.query(`INSERT INTO generations (user_id, provider, model, input_tokens, output_tokens, created_at)
        SELECT user_id, provider, model, input_tokens, output_tokens, created_at FROM pages
        WHERE copied_from IS NULL AND provider <> 'beispiel' AND NOT EXISTS (SELECT 1 FROM generations)`);
      // Direkt erzeugte Bilder für Lernaufgaben (Bilddaten base64 in der DB, Freigabelink für Lernende/Moodle)
      await sql.query(`CREATE TABLE IF NOT EXISTS images (
        id            SERIAL PRIMARY KEY,
        user_id       INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        title         TEXT NOT NULL,
        einsatz       TEXT,
        thema         TEXT,
        params        JSONB NOT NULL DEFAULT '{}'::jsonb,
        prompt        TEXT NOT NULL,
        instruction   TEXT,
        parent_id     INTEGER,
        provider      TEXT NOT NULL,
        model         TEXT,
        size          TEXT,
        quality       TEXT,
        input_tokens  INTEGER NOT NULL DEFAULT 0,
        output_tokens INTEGER NOT NULL DEFAULT 0,
        duration_ms   INTEGER,
        mime          TEXT NOT NULL DEFAULT 'image/jpeg',
        data_b64      TEXT NOT NULL,
        share_token   TEXT UNIQUE,
        created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )`);
      await sql.query(`ALTER TABLE images ADD COLUMN IF NOT EXISTS pool BOOLEAN NOT NULL DEFAULT FALSE`);
      await sql.query(`ALTER TABLE images ADD COLUMN IF NOT EXISTS school BOOLEAN NOT NULL DEFAULT FALSE`);
      await sql.query(`ALTER TABLE images ADD COLUMN IF NOT EXISTS beispiel BOOLEAN NOT NULL DEFAULT FALSE`);
      await sql.query(`ALTER TABLE images ADD COLUMN IF NOT EXISTS copied_from INTEGER`);
      await sql.query(`CREATE TABLE IF NOT EXISTS moodle_links (
        user_id    INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
        base_url   TEXT NOT NULL,
        token_enc  TEXT NOT NULL,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )`);
      // KI-Lerncoach (Zusatzoption pro Lehrperson; pro Seite ein-/ausschaltbar; Zähler ohne Gesprächsinhalte)
      await sql.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS coach BOOLEAN NOT NULL DEFAULT FALSE`);
      await sql.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS coach_paid BOOLEAN NOT NULL DEFAULT FALSE`);
      // Kontingente ab Dezember 2026 (Claude 5 statt 10, Coach 500 statt 1000): Wer beim Einführen dieser Spalte schon ein Abo hatte
      // (auch gekündigt, aber noch bezahlt), behält die bisherigen Mengen. Läuft nur einmal, zusammen mit dem Anlegen der Spalte.
      await sql.query(`DO $$ BEGIN
        IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = 'users' AND column_name = 'mengen_alt') THEN
          ALTER TABLE users ADD COLUMN mengen_alt BOOLEAN NOT NULL DEFAULT FALSE;
          UPDATE users SET mengen_alt = TRUE WHERE payrexx_subscription_id IS NOT NULL
            OR (NOT pending AND institution_id IS NULL AND valid_until >= CURRENT_DATE);
        END IF;
      EXCEPTION WHEN duplicate_column THEN NULL;
      END $$`);
      // Anonyme Auswertung: Anzahl Coach-Fragen je Seite, Tag und Reiter/Zugang (keine Inhalte)
      await sql.query(`CREATE TABLE IF NOT EXISTS coach_topics (
        page_id  INTEGER NOT NULL REFERENCES pages(id) ON DELETE CASCADE,
        day      DATE NOT NULL,
        reiter   TEXT NOT NULL,
        n        INTEGER NOT NULL DEFAULT 0,
        PRIMARY KEY (page_id, day, reiter)
      )`);
      await sql.query(`ALTER TABLE pages ADD COLUMN IF NOT EXISTS coach BOOLEAN NOT NULL DEFAULT FALSE`);
      await sql.query(`ALTER TABLE pages ADD COLUMN IF NOT EXISTS coach_stil TEXT NOT NULL DEFAULT 'gestuft'`);
      await sql.query(`ALTER TABLE pages ADD COLUMN IF NOT EXISTS coach_provider TEXT NOT NULL DEFAULT 'infomaniak'`);
      // Lösungen über den Freigabelink zeigen (Schalter der Lehrperson, nur neue Seitenversionen)
      await sql.query(`ALTER TABLE pages ADD COLUMN IF NOT EXISTS loesung_offen BOOLEAN NOT NULL DEFAULT FALSE`);
      // Nachbessern: alle Fassungen einer Seite (auch die vor dem ersten Nachbessern, auftrag = ''); pages.fassung_id = aktive Fassung.
      // Ersetzt page_versions (nur auf der Testplattform genutzt, kann dort gelöscht werden). Protokollzeilen zählen nicht zum Kontingent.
      await sql.query(`CREATE TABLE IF NOT EXISTS page_fassungen (
        id            SERIAL PRIMARY KEY,
        page_id       INTEGER NOT NULL REFERENCES pages(id) ON DELETE CASCADE,
        html          TEXT NOT NULL,
        auftrag       TEXT NOT NULL,
        provider      TEXT NOT NULL,
        model         TEXT,
        input_tokens  INTEGER NOT NULL DEFAULT 0,
        output_tokens INTEGER NOT NULL DEFAULT 0,
        created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )`);
      await sql.query(`CREATE INDEX IF NOT EXISTS page_fassungen_page ON page_fassungen (page_id, created_at DESC)`);
      await sql.query(`ALTER TABLE pages ADD COLUMN IF NOT EXISTS fassung_id INTEGER`);
      await sql.query(`ALTER TABLE generations ADD COLUMN IF NOT EXISTS nachbessern BOOLEAN NOT NULL DEFAULT FALSE`);
      // Abgebrochene Erzeugungen (ok = false): Anteil am Kontingent in Zehnteln (0, 5 = ab 2 Minuten, 10 = über 3 Minuten)
      await sql.query(`ALTER TABLE generations ADD COLUMN IF NOT EXISTS zehntel INTEGER`);
      // Design der Seite (designs/*.css), beim Ausliefern eingesetzt; NULL = Seite unverändert ausliefern (ältere Seiten)
      await sql.query(`ALTER TABLE pages ADD COLUMN IF NOT EXISTS design TEXT`);
      await sql.query(`CREATE TABLE IF NOT EXISTS coach_usage (
        page_id       INTEGER NOT NULL REFERENCES pages(id) ON DELETE CASCADE,
        day           DATE NOT NULL,
        messages      INTEGER NOT NULL DEFAULT 0,
        input_tokens  INTEGER NOT NULL DEFAULT 0,
        output_tokens INTEGER NOT NULL DEFAULT 0,
        PRIMARY KEY (page_id, day)
      )`);
      // Klassen und Gruppen: jede Lehrperson ordnet ihre Seiten beliebig vielen eigenen Gruppen zu;
      // eine Gruppe kann einen Klassenlink haben (Übersicht aller freigegebenen Seiten der Gruppe, ohne Login)
      await sql.query(`CREATE TABLE IF NOT EXISTS lerngruppen (
        id           SERIAL PRIMARY KEY,
        user_id      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        name         TEXT NOT NULL,
        beschreibung TEXT,
        share_token  TEXT UNIQUE,
        created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        UNIQUE (user_id, name)
      )`);
      await sql.query(`CREATE TABLE IF NOT EXISTS lerngruppe_seiten (
        page_id  INTEGER NOT NULL REFERENCES pages(id) ON DELETE CASCADE,
        group_id INTEGER NOT NULL REFERENCES lerngruppen(id) ON DELETE CASCADE,
        added_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        PRIMARY KEY (page_id, group_id)
      )`);
      // Aufträge im Hintergrund (Erzeugen und Nachbessern, siehe lib/auftraege.ts). In pages landen nur fertige Seiten.
      // material: Text der hochgeladenen Datei, nur solange der Auftrag läuft oder für «Erneut versuchen» (nach Erfolg gelöscht).
      await sql.query(`CREATE TABLE IF NOT EXISTS auftraege (
        id            SERIAL PRIMARY KEY,
        user_id       INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        art           TEXT NOT NULL,
        page_id       INTEGER REFERENCES pages(id) ON DELETE CASCADE,
        status        TEXT NOT NULL DEFAULT 'laeuft',
        titel         TEXT NOT NULL DEFAULT '',
        params        JSONB,
        material      TEXT,
        material_name TEXT,
        auftrag       TEXT,
        provider      TEXT NOT NULL,
        modell        TEXT,
        design        TEXT,
        fehler        TEXT,
        notiz         TEXT,
        fortschritt   INTEGER NOT NULL DEFAULT 0,
        gestartet     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        beendet       TIMESTAMPTZ
      )`);
      // Pro Person höchstens ein laufender Auftrag je Bereich (Index weiter unten, nach der Spalte bereich)
      await sql.query(`CREATE INDEX IF NOT EXISTS auftraege_page ON auftraege (page_id) WHERE page_id IS NOT NULL`);
      // Bilder im Hintergrund (art 'bild' / 'bild_nachbessern'): eigener Bereich, damit je eine Seite und ein Bild
      // gleichzeitig laufen können; image_id = Ausgangsbild beim Nachbessern, ergebnis_id = entstandenes Bild
      await sql.query(`ALTER TABLE auftraege ADD COLUMN IF NOT EXISTS bereich TEXT NOT NULL DEFAULT 'seite'`);
      await sql.query(`ALTER TABLE auftraege ADD COLUMN IF NOT EXISTS image_id INTEGER REFERENCES images(id) ON DELETE CASCADE`);
      await sql.query(`ALTER TABLE auftraege ADD COLUMN IF NOT EXISTS ergebnis_id INTEGER`);
      await sql.query(`DROP INDEX IF EXISTS auftraege_ein_lauf`); // alter Index ohne Bereich
      await sql.query(`CREATE UNIQUE INDEX IF NOT EXISTS auftraege_ein_lauf_bereich ON auftraege (user_id, bereich) WHERE status = 'laeuft'`);
      // Bilder nachbessern: alle Fassungen eines Bildes (auch die vor dem ersten Nachbessern, instruction = '');
      // images.data_b64 ist immer die aktive Fassung (images.fassung_id), damit der Bildlink gleich bleibt
      await sql.query(`CREATE TABLE IF NOT EXISTS image_fassungen (
        id            SERIAL PRIMARY KEY,
        image_id      INTEGER NOT NULL REFERENCES images(id) ON DELETE CASCADE,
        instruction   TEXT NOT NULL,
        mime          TEXT NOT NULL,
        data_b64      TEXT NOT NULL,
        size          TEXT,
        provider      TEXT NOT NULL,
        model         TEXT,
        quality       TEXT,
        input_tokens  INTEGER NOT NULL DEFAULT 0,
        output_tokens INTEGER NOT NULL DEFAULT 0,
        created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )`);
      await sql.query(`CREATE INDEX IF NOT EXISTS image_fassungen_image ON image_fassungen (image_id, created_at DESC)`);
      await sql.query(`ALTER TABLE images ADD COLUMN IF NOT EXISTS fassung_id INTEGER`);
    })().catch((e) => {
      readyPromise = null;
      throw e;
    });
  }
  return readyPromise;
}
