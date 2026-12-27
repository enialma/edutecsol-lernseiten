"use client";
import { Fragment, useEffect, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { systemPrompt, userPrompt, type BildBeilage, type GenParams, type Typ } from "@/lib/prompt";
import { DIFFART_WAHL, EIGEN_PREFIX, INFO, MAX_EIGEN_LEN, MAX_EIGENE, SOZIALFORMEN, defaultZugaenge, zugangOptionen, type DiffartWahl, type InfoText } from "@/lib/achsen";
import { MAX_UPLOAD_BYTES } from "@/lib/limits";
import { istSchritte, type Design } from "@/lib/designs";
import { ENTWURF_ZUGAENGE, entwurfAlsAufgaben, type Entwurf } from "@/lib/entwurf";
import { KOSTEN_SEITE, kontZahl, reicht, restKontingent } from "@/lib/kontingent";
import AuftragLauf from "../AuftragLauf";

// Aufrunden, damit eine knapp zu grosse Datei nicht als «4 MB» neben «höchstens 4 MB» erscheint
const mb = (bytes: number) => (Math.ceil(bytes / 1024 / 1024 * 10) / 10).toLocaleString("de-CH");

type ProviderOpt = { id: string; label: string; model: string; used: number; limit: number | null };
type Preset = { id: string; label: string; fach?: string; stufe?: string; diffart?: string; zugaenge?: string[]; sozialformen?: string[]; sprache?: string; twist?: string; niveau?: string };
/** Eigenes Bild zur Auswahl als Material; svg = exakte Zeichnung, v = aktive Fassung (für das Vorschaubild). */
type Bild = { id: number; title: string; svg: boolean; v: number; datum: string };
/** Laufender Auftrag (Hintergrund), letzte Erzeugung (Ergebnis) und Vorlage aus einem fehlgeschlagenen Versuch (?von=<id>). */
type Lauf = { id: number; titel: string; fortschritt: number; sekunden: number };
type Letzte = { id: number; status: string; titel: string; fehler: string | null; page_id: number | null };
type Vorlage = { id: number; params: Record<string, unknown>; provider: string; design: string | null; modell: string | null; fehler: string | null; dateiName: string | null; dateiZeichen: number; text: string };

const TYP = [["lernseite", "Lernseite"], ["arbeitsblatt", "Arbeitsblatt"], ["pruefung", "Prüfungsvorbereitung"], ["spiel", "Lernspiel"], ["hilfe", "Lernhilfe"]];
const DAUER = [["20", "20 Minuten"], ["30", "30 Minuten"], ["45", "45 Minuten"]];
const DIFFART = [["niveau", "nach Niveau (Hilfe)"], ["lerntyp", "nach Lerntyp"], ["interesse", "nach Berufsfeld"]];
const SOZIAL = SOZIALFORMEN.map((o) => [o.v, o.name]);
const SPRACHE = [["standard", "Standard"], ["einfach", "vereinfachte Sprache"], ["glossar", "Fachbegriffe mit Glossar"], ["zweisprachig", "Schlüsselbegriffe zweisprachig"]];
const TWIST = [["auto", "passend wählen"], ["ausreisser", "Ausreisser/Robustheit"], ["vergleich", "Fälle vergleichen"], ["grenzfall", "Grenzfall"], ["fehler", "Fehler erkennen"], ["methoden", "Methoden vergleichen"], ["transfer", "Transfer/Anwendung"]];
const NIVEAU = [["reproduzieren", "reproduzieren"], ["anwenden", "anwenden"], ["beurteilen", "beurteilen"]];
// Vierte Wahl nur mit Bild (Lernseite und Arbeitsblatt): Beschriftungsaufgabe mit nummerierten Pfeilen
const BESCHRIFTEN = ["beschriften", "Bild beschriften"];
const MAX_TEILE_LEN = 500;

type State = {
  typ: string; dauer: string;
  fach: string; stufe: string; thema: string; extra: string; material: string;
  diffart: DiffartWahl; zugaenge: string[]; eigeneBerufsfelder: string[]; sozialformen: string[];
  sprache: string; zweitsprache: string; twist: string; niveau: string; provider: string; bild: number; modell: string;
  aufgaben: string; aufgabenText: string; latex: boolean;
  /** Nur bei Niveau «beschriften»: Teile, die beschriftet werden sollen (leer = KI wählt). */
  teile: string;
  design: string;
};

/** Erklärzeilen für einen Info-Kreis aus den Knopf-Optionen und den Texten in lib/achsen.ts. */
const infoItems = (info: InfoText, opts: string[][]): [string, string][] => opts.map(([v, l]) => [l, info.opts[v] ?? ""]);

// ---------- Bausteine (auf Modulebene, damit sie beim Tippen nicht neu erzeugt werden und den Fokus behalten) ----------

/** Einfachauswahl als Knopfreihe. */
function Seg({ label, value, opts, onPick, disabled }: { label: string; value: string; opts: string[][]; onPick: (v: string) => void; disabled: boolean }) {
  return (
    <div className="seg" role="radiogroup" aria-label={label}>
      {opts.map(([v, l]) => (
        <button type="button" key={v} role="radio" aria-checked={value === v} className={value === v ? "on" : ""} onClick={() => onPick(v)} disabled={disabled}>{l}</button>
      ))}
    </div>
  );
}

/** Mehrfachauswahl als Knopfreihe; der letzte gewählte Wert lässt sich nicht abwählen. Reihenfolge wie in opts. */
function MultiSeg({ label, value, opts, onChange, disabled }: { label: string; value: string[]; opts: string[][]; onChange: (v: string[]) => void; disabled: boolean }) {
  const toggle = (v: string) => {
    const was = value.includes(v);
    if (was && value.length <= 1) return;
    onChange(opts.map(([x]) => x).filter((x) => (x === v ? !was : value.includes(x))));
  };
  return (
    <div className="seg" role="group" aria-label={label}>
      {opts.map(([v, l]) => (
        <button type="button" key={v} className={value.includes(v) ? "on" : ""} aria-pressed={value.includes(v)} onClick={() => toggle(v)} disabled={disabled}>{l}</button>
      ))}
    </div>
  );
}

/** Info-Kreis rechts neben einer Überschrift: Erklärung nur beim Darüberfahren, nicht klickbar (Tastatur: beim Fokus). */
function InfoKreis({ id, title, items, note }: { id: string; title: string; items: [string, string][]; note?: string }) {
  return (
    <div className="info-wrap">
      <span className="info-btn" tabIndex={0} role="note" aria-label={`Erklärung zu «${title}»`} aria-describedby={id}>i</span>
      <div className="info-box" id={id} role="tooltip">
        <dl>{items.map(([dt, dd]) => <Fragment key={dt}><dt>{dt}</dt><dd>{dd}</dd></Fragment>)}</dl>
        {note && <p>{note}</p>}
      </div>
    </div>
  );
}

/** Designauswahl als Vorschaukarten (Farbtupfer, Name, ein Satz); gleiche Klassen wie auf der Detailseite. */
function DesignWahl({ designs, value, onPick, disabled }: { designs: Design[]; value: string; onPick: (v: string) => void; disabled: boolean }) {
  return (
    <div className="designs" role="radiogroup" aria-label="Design">
      {designs.map((d) => (
        <button type="button" key={d.id} role="radio" aria-checked={value === d.id} className={`design-opt${value === d.id ? " on" : ""}`} onClick={() => onPick(d.id)} disabled={disabled}>
          <span className="design-dots" aria-hidden="true">{d.farben.map((f) => <i key={f} style={{ background: f }} />)}</span>
          <b>{d.name}</b>
          <span>{d.beschreibung}</span>
        </button>
      ))}
    </div>
  );
}

/** Überschrift eines Feldes mit optionalem Info-Kreis am rechten Rand. */
function FieldHead({ label, htmlFor, info, first, gross }: { label: string; htmlFor?: string; info?: ReactNode; first?: boolean; gross?: boolean }) {
  return (
    <div className="field-head" style={first ? { marginTop: 0 } : undefined}>
      <label htmlFor={htmlFor} className={gross ? "head-gross" : undefined}>{label}</label>
      {info}
    </div>
  );
}

/** Zugänge passend zur Differenzierungsart (Mehrfachauswahl, mindestens einer); bei Berufsfeld mit «+» für eigene Felder. */
function ZugangWahl({ diffart, gewaehlt, eigene, onChange, disabled }: {
  diffart: DiffartWahl; gewaehlt: string[]; eigene: string[];
  onChange: (zugaenge: string[], eigene: string[]) => void; disabled: boolean;
}) {
  const [addOpen, setAddOpen] = useState(false);
  const [text, setText] = useState("");
  const opts = zugangOptionen(diffart, eigene);
  const berufsfeld = diffart === "interesse";

  const toggle = (v: string) => {
    const was = gewaehlt.includes(v);
    if (was && gewaehlt.length <= 1) return;
    // Reihenfolge der Skala beibehalten, damit A, B, C … der Stufung folgen
    onChange(opts.map((o) => o.v).filter((x) => (x === v ? !was : gewaehlt.includes(x))), eigene);
  };
  const add = () => {
    const name = text.trim().slice(0, MAX_EIGEN_LEN);
    if (!name || eigene.length >= MAX_EIGENE || opts.some((o) => o.name.toLowerCase() === name.toLowerCase())) return;
    const neu = [...eigene, name];
    // Ein neues Feld ist sofort gewählt
    onChange(zugangOptionen(diffart, neu).map((o) => o.v).filter((x) => x === EIGEN_PREFIX + name || gewaehlt.includes(x)), neu);
    setText("");
    if (neu.length >= MAX_EIGENE) setAddOpen(false);
  };
  const remove = (name: string) => {
    const rest = gewaehlt.filter((x) => x !== EIGEN_PREFIX + name);
    if (!rest.length) return; // mindestens ein Zugang bleibt
    onChange(rest, eigene.filter((n) => n !== name));
  };

  return (
    <>
      <div className="seg" role="group" aria-label="Zugänge">
        {opts.map((o) => (
          <Fragment key={o.v}>
            <button type="button" className={gewaehlt.includes(o.v) ? "on" : ""} aria-pressed={gewaehlt.includes(o.v)} onClick={() => toggle(o.v)} disabled={disabled}>{o.name}</button>
            {o.v.startsWith(EIGEN_PREFIX) && (
              <button type="button" className="del-btn" aria-label={`«${o.name}» entfernen`} onClick={() => remove(o.name)} disabled={disabled}>×</button>
            )}
          </Fragment>
        ))}
        {berufsfeld && eigene.length < MAX_EIGENE && (
          <button type="button" className="add-btn" aria-label="Eigenes Berufsfeld hinzufügen" aria-expanded={addOpen} aria-controls="eigenes-feld" onClick={() => setAddOpen((o) => !o)} disabled={disabled}>+</button>
        )}
      </div>
      {berufsfeld && addOpen && eigene.length < MAX_EIGENE && (
        <div className="add-row" id="eigenes-feld">
          <input
            value={text} maxLength={MAX_EIGEN_LEN} autoFocus disabled={disabled}
            aria-label="Eigenes Berufsfeld" placeholder="z. B. Landwirtschaft, Logistik, Kosmetik"
            onChange={(e) => setText(e.target.value)}
            // Enter fügt hinzu, statt das ganze Formular abzuschicken
            onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); add(); } if (e.key === "Escape") setAddOpen(false); }}
          />
          <button type="button" className="btn small ghost" onClick={add} disabled={disabled}>Hinzufügen</button>
        </div>
      )}
    </>
  );
}

/** Einstellungen wie im Server (app/api/erzeugen/route.ts) zu GenParams; Achsen nur bei Lernseite und Arbeitsblatt. */
function paramsAus(s: State): GenParams {
  const typ = s.typ as Typ;
  const n = Number(s.aufgaben);
  const p: GenParams = {
    typ, dauer: (Number(s.dauer) === 20 ? 20 : Number(s.dauer) === 45 ? 45 : 30) as 20 | 30 | 45,
    fach: s.fach.trim(), stufe: s.stufe.trim(), thema: s.thema.trim(), extra: s.extra.trim(),
    diffart: s.diffart, sprache: s.sprache as GenParams["sprache"], zweitsprache: s.zweitsprache.trim(),
    twist: s.twist as GenParams["twist"], niveau: (s.niveau === "beschriften" && typ !== "lernseite" && typ !== "arbeitsblatt" ? "anwenden" : s.niveau) as GenParams["niveau"],
  };
  if (typ === "lernseite" || typ === "arbeitsblatt") {
    if (p.niveau === "beschriften") {
      if (s.bild > 0) { if (s.teile.trim()) p.beschriftenTeile = s.teile.trim(); }
      else p.niveau = "anwenden";
    }
    p.zugaenge = s.zugaenge;
    p.sozialformen = s.sozialformen as GenParams["sozialformen"];
    if (s.diffart === "interesse" && s.eigeneBerufsfelder.length) p.eigeneBerufsfelder = s.eigeneBerufsfelder;
    if (Number.isInteger(n) && n >= 1 && n <= 12) p.aufgaben = n;
    if (s.aufgabenText.trim()) p.aufgabenText = s.aufgabenText.trim();
    if (s.latex) p.latex = true;
  }
  return p;
}

/** Zeigt den Prompt, den der Server mit diesen Einstellungen an die KI schicken würde. */
function PromptVorschau({ s, hatDatei, bild }: { s: State; hatDatei: boolean; bild: Bild | null }) {
  const p = paramsAus(s);
  const schritte = p.typ === "lernseite" && istSchritte(s.design);
  // Ein gewähltes Bild bekommt erst beim Erzeugen seinen öffentlichen Link (nur Lernseite und Arbeitsblatt binden es ein);
  // das Bild selbst bzw. der SVG-Quelltext kommt erst beim Erzeugen dazu
  let beilage: BildBeilage | undefined;
  if (bild) {
    const einbinden = p.typ === "lernseite" || p.typ === "arbeitsblatt";
    p.bild = {
      id: bild.id, url: einbinden ? "[Bildlink wird beim Erzeugen eingesetzt]" : "", title: bild.title, auftrag: "[Arbeitsauftrag passend zum Bildeinsatz]",
      alt: `KI-generierte Illustration: ${bild.title}`, svg: bild.svg, size: null, beschreibung: bild.svg ? undefined : "[Bildprompt, mit dem das Bild erzeugt wurde]",
    };
    beilage = bild.svg ? { beigelegt: false, quelle: "[SVG-Quelltext der Zeichnung wird beim Erzeugen eingesetzt]" } : { beigelegt: true };
  }
  // Eine Datei liest erst der Server aus; in der Vorschau steht dafür ein Platzhalter
  const material = hatDatei
    ? { name: "Datei", text: "[Text der hochgeladenen Datei wird beim Erzeugen ausgelesen und hier eingefügt]" }
    : s.material.trim() ? { name: "", text: s.material } : null;
  return (
    <div id="generierter-prompt" style={{ marginTop: ".6rem" }}>
      <p className="small-note" style={{ margin: "0 0 .4rem" }}>So geht der Auftrag mit den aktuellen Einstellungen an die KI. Er ändert sich, wenn du oben etwas umstellst.</p>
      {bild && !bild.svg && <p className="small-note" style={{ margin: "0 0 .4rem" }}>Das Bild «{bild.title}» geht zusammen mit diesem Text an die KI.</p>}
      <pre className="prompt-box">{userPrompt(p, material, beilage, schritte)}</pre>
      <details style={{ marginTop: ".5rem" }}>
        <summary style={{ cursor: "pointer" }} className="small-note">Feste Regeln und Designbasis (System-Prompt)</summary>
        <pre className="prompt-box" style={{ marginTop: ".4rem" }}>{systemPrompt(p.typ, schritte)}</pre>
      </details>
    </div>
  );
}

/** Fenster mit den eigenen Bildern als Vorschaubilder, neueste zuerst; ein Klick wählt das Bild als Material. */
function BildWahl({ dialogRef, bilder, gewaehlt, onPick }: { dialogRef: React.RefObject<HTMLDialogElement | null>; bilder: Bild[]; gewaehlt: number; onPick: (id: number) => void }) {
  const zu = () => dialogRef.current?.close();
  return (
    // Klick neben das Fenster (auf den abgedunkelten Hintergrund) schliesst es, Esc ebenso
    <dialog ref={dialogRef} className="nb-dialog" aria-labelledby="bw-h" onClick={(e) => e.target === dialogRef.current && zu()}>
      <div className="nb-dialog-in">
        <div className="nb-dialog-head">
          <h3 id="bw-h">Bild wählen</h3>
          <button type="button" className="nb-dialog-x" aria-label="Schliessen" onClick={zu}>×</button>
        </div>
        <p className="small-note">Deine Bilder, neueste zuerst. Die KI schaut das Bild beim Erzeugen an; Lernseite und Arbeitsblatt bauen es zudem als Bildaufgabe ein.</p>
        <ul className="bild-wahl">
          {bilder.map((b) => (
            <li key={b.id}>
              <button type="button" className={b.id === gewaehlt ? "on" : undefined} aria-pressed={b.id === gewaehlt} onClick={() => { onPick(b.id); zu(); }}>
                <img src={`/app/bilder/${b.id}/jpg?v=${b.v}`} alt="" loading="lazy" />
                <span><b>{b.title}</b><small>{b.svg ? "Exakte Zeichnung · " : ""}{b.datum}</small></span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </dialog>
  );
}

const STEPS = ["Material geben", "Was entsteht", "Einstellungen", "Erzeugen"];
const TYP_KURZ: Record<string, string> = {
  lernseite: "Eine Kernaufgabe, mehrere Zugänge",
  arbeitsblatt: "Dieselben Zugänge, für Papier",
  pruefung: "Lernziele, Übungsprüfung, Lücken",
  spiel: "Vier Levels, Punkte und Serie",
  hilfe: "Merkblatt, Lernkarten, Glossar",
};
const label = (opts: string[][], v: string) => opts.find(([x]) => x === v)?.[1] ?? v;

/**
 * laeuft: Auftrag, der gerade im Hintergrund läuft (pro Person höchstens einer); dann ist «Erzeugen» gesperrt.
 * letzte: letzte Erzeugung, für «Fertig» oder die Fehlermeldung, wenn man im Formular geblieben ist.
 * entwurf: Entwurf aus dem Assistenten (?entwurf=<Gespräch>), füllt Thema, Rahmen, Zugänge und Aufgaben vor.
 * vorlage: Angaben eines fehlgeschlagenen Versuchs (nur beim ersten Anzeigen übernommen); das Material bleibt beim Auftrag.
 */
export default function Form({ providers, presets, bilder, initialBild, initialTyp, isAdmin, designs, laeuft, letzte, vorlage, entwurf }: { providers: ProviderOpt[]; presets: Preset[]; bilder: Bild[]; initialBild: number; initialTyp?: string; isAdmin: boolean; designs: Design[]; laeuft: Lauf | null; letzte: Letzte | null; vorlage: Vorlage | null; entwurf?: Entwurf | null }) {
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);
  const pickRef = useRef<HTMLButtonElement>(null);
  const [s, setS] = useState<State>(() => {
    const basis: State = {
      typ: TYP.some(([v]) => v === initialTyp) ? (initialTyp as string) : "lernseite", dauer: "30",
      fach: "", stufe: "", thema: "", extra: "", material: "",
      diffart: "niveau", zugaenge: defaultZugaenge("niveau"), eigeneBerufsfelder: [], sozialformen: ["einzel"],
      sprache: "standard", zweitsprache: "", twist: "auto", niveau: "anwenden",
      provider: (providers.find((p) => reicht(p, KOSTEN_SEITE)) ?? providers[0]).id,
      bild: bilder.some((b) => b.id === initialBild) ? initialBild : 0,
      modell: "",
      aufgaben: "", aufgabenText: "", latex: false, teile: "",
      design: designs[0]?.id ?? "klassisch",
    };
    // Angaben aus einem fehlgeschlagenen Versuch übernehmen
    const vp = (vorlage?.params ?? null) as Partial<GenParams> | null;
    if (!vorlage || !vp) {
      return entwurf
        ? { ...basis, typ: "lernseite", thema: entwurf.thema, fach: entwurf.fach, stufe: entwurf.stufe, zugaenge: ENTWURF_ZUGAENGE.map((z) => z.v), aufgabenText: entwurfAlsAufgaben(entwurf) }
        : basis;
    }
    const diffart = (DIFFART_WAHL as string[]).includes(String(vp.diffart)) ? (vp.diffart as DiffartWahl) : basis.diffart;
    const bild = vp.bild?.id && bilder.some((b) => b.id === vp.bild!.id) ? vp.bild.id : basis.bild;
    return {
      ...basis,
      typ: TYP.some(([v]) => v === vp.typ) ? String(vp.typ) : basis.typ,
      dauer: vp.dauer ? String(vp.dauer) : basis.dauer,
      fach: vp.fach ?? "", stufe: vp.stufe ?? "", thema: vp.thema ?? "", extra: vp.extra ?? "", material: vorlage.text,
      diffart, zugaenge: vp.zugaenge?.length ? vp.zugaenge : defaultZugaenge(diffart),
      eigeneBerufsfelder: vp.eigeneBerufsfelder ?? [], sozialformen: vp.sozialformen?.length ? vp.sozialformen : basis.sozialformen,
      sprache: vp.sprache ?? basis.sprache, zweitsprache: vp.zweitsprache ?? "", twist: vp.twist ?? basis.twist,
      niveau: vp.niveau === "beschriften" && !bild ? basis.niveau : vp.niveau ?? basis.niveau,
      provider: providers.some((p) => p.id === vorlage.provider) ? vorlage.provider : basis.provider,
      bild, teile: vp.beschriftenTeile ?? "",
      modell: isAdmin ? vorlage.modell ?? "" : "",
      aufgaben: vp.aufgaben ? String(vp.aufgaben) : "", aufgabenText: vp.aufgabenText ?? "", latex: !!vp.latex,
      design: vorlage.design && designs.some((d) => d.id === vorlage.design) ? vorlage.design : basis.design,
    };
  });
  // Mit Vorlage gleich zur Übersicht vor dem Erzeugen (die Zusammenfassung zeigt alle Angaben)
  const [step, setStep] = useState(vorlage ? 4 : entwurf ? 3 : 1);
  // Fehlgeschlagener Versuch, aus dem diese Angaben stammen (wird beim nächsten Erzeugen ersetzt), und dessen Datei
  const [vonId, setVonId] = useState<number | null>(vorlage?.id ?? null);
  const [vorDatei, setVorDatei] = useState<{ name: string; zeichen: number } | null>(vorlage?.dateiName ? { name: vorlage.dateiName, zeichen: vorlage.dateiZeichen } : null);
  // Hier gestarteter Auftrag; beobachtet = dessen Ergebnis wird angezeigt; beendet = schon fertig gemeldete
  const [start, setStart] = useState<{ id: number; titel: string } | null>(null);
  const [beobachtet, setBeobachtet] = useState<number | null>(laeuft?.id ?? null);
  const [beendet, setBeendet] = useState<number[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [promptOpen, setPromptOpen] = useState(false);
  const [dateiName, setDateiName] = useState("");
  const [dateiFehler, setDateiFehler] = useState<string | null>(null);
  const bildWahlRef = useRef<HTMLDialogElement>(null);
  const bildPickRef = useRef<HTMLButtonElement>(null);
  // Feinsteuerung aufgeklappt: von Hand oder automatisch, sobald «Bild beschriften» gewählt wird (Feld für die Teile)
  const [feinOffen, setFeinOffen] = useState(() => s.niveau === "beschriften" || !!entwurf);
  const set = <K extends keyof State>(k: K, v: State[K]) => setS((p) => ({ ...p, [k]: v }));
  const gewaehltesBild = bilder.find((b) => b.id === s.bild) ?? null;
  /** Bild wählen oder entfernen (0); ohne Bild gibt es keine Beschriftungsaufgabe mehr. */
  const setBild = (id: number) => setS((p) => ({ ...p, bild: id, niveau: !id && p.niveau === "beschriften" ? "anwenden" : p.niveau }));
  const pruefung = s.typ === "pruefung";
  const spiel = s.typ === "spiel";
  const hilfe = s.typ === "hilfe";
  const arbeitsblatt = s.typ === "arbeitsblatt";
  // Lernseite und Arbeitsblatt teilen sich die didaktischen Achsen
  const lernseite = !pruefung && !spiel && !hilfe;
  const rahmenFehlt = !s.fach.trim() || !s.stufe.trim();

  function applyPreset(p: Preset) {
    setS((prev) => {
      const diffart = (DIFFART_WAHL as string[]).includes(p.diffart ?? "") ? (p.diffart as DiffartWahl) : prev.diffart;
      return {
        ...prev, thema: "", extra: "", aufgaben: "", aufgabenText: "",
        fach: p.fach ?? prev.fach, stufe: p.stufe ?? prev.stufe, diffart,
        zugaenge: p.zugaenge ?? defaultZugaenge(diffart), sozialformen: p.sozialformen ?? ["einzel"],
        sprache: p.sprache ?? prev.sprache, twist: p.twist ?? prev.twist, niveau: p.niveau ?? prev.niveau,
      };
    });
  }

  /** Wechselt den Schritt; «Erzeugen» ist erst erreichbar, wenn Fach und Zielstufe stehen. */
  function go(n: number) {
    if (busy) return;
    if (n === 4 && rahmenFehlt) {
      setStep(3);
      setError("Bitte Fach und Zielstufe ausfüllen. Beide stehen unter «Einstellungen» im Abschnitt «Rahmen».");
      return;
    }
    setError(null);
    setStep(Math.min(4, Math.max(1, n)));
    window.scrollTo({ top: 0 });
  }

  /** Zu grosse Dateien gleich beim Auswählen abweisen, nicht erst beim Erzeugen. */
  function dateiGewaehlt(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    if (f && f.size > MAX_UPLOAD_BYTES) {
      e.target.value = "";
      setDateiName("");
      setDateiFehler(`Die Datei «${f.name}» ist ${mb(f.size)} MB gross, erlaubt sind höchstens ${mb(MAX_UPLOAD_BYTES)} MB. Tipp: PDF verkleinern oder nur die nötigen Seiten hochladen.`);
      return;
    }
    setDateiFehler(null);
    setDateiName(f?.name ?? "");
    // Eine neue Datei ersetzt die Datei aus dem letzten Versuch
    if (f) setVorDatei(null);
  }

  /** Gewählte Datei wieder entfernen (× neben dem Dateinamen). */
  function dateiEntfernen() {
    if (fileRef.current) fileRef.current.value = "";
    setDateiName("");
    setDateiFehler(null);
    pickRef.current?.focus();
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    // Enter in einem Feld führt zum nächsten Schritt; erzeugt wird erst im letzten
    if (step < 4) return go(step + 1);
    if (rahmenFehlt) return go(4);
    setError(null);
    setBusy(true);
    const fd = new FormData();
    // Mehrfachwerte (Zugänge, eigene Berufsfelder, Sozialformen) als JSON
    Object.entries(s).forEach(([k, v]) => fd.set(k, Array.isArray(v) ? JSON.stringify(v) : String(v)));
    const f = fileRef.current?.files?.[0];
    if (f) fd.set("datei", f);
    // Aus einem fehlgeschlagenen Versuch: diesen ersetzen und, ohne neue Datei, dessen Material nehmen
    if (vonId) fd.set("von", String(vonId));
    if (vonId && !f && vorDatei) fd.set("vonMaterial", "1");
    try {
      // Der Server prüft, liest das Material und startet den Auftrag im Hintergrund. Man bleibt im Formular:
      // oben erscheint der Ladekreis, am Ende «Fertig» mit Link oder die Fehlermeldung, die Angaben bleiben stehen
      const res = await fetch("/api/erzeugen", { method: "POST", body: fd });
      if (!res.ok) throw new Error(await res.text());
      const data = (await res.json()) as { auftrag: number; titel: string };
      setStart({ id: data.auftrag, titel: data.titel });
      setBeobachtet(data.auftrag);
      setVonId(null);
      if (vorlage) window.history.replaceState(null, "", "/app/erzeugen");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  const current = providers.find((p) => p.id === s.provider) ?? providers[0];
  // Laufender Auftrag: hier gestartet oder schon vorher (vom Server), ausser er ist schon fertig gemeldet
  const aktiv: Lauf | null = start && !beendet.includes(start.id) ? { ...start, fortschritt: 0, sekunden: 0 } : laeuft && !beendet.includes(laeuft.id) ? laeuft : null;
  // Ergebnis des beobachteten Auftrags, sobald er nicht mehr läuft
  const ergebnis = !aktiv && letzte && letzte.id === beobachtet && letzte.status !== "laeuft" ? letzte : null;
  // Fehlgeschlagen oder abgebrochen: beim nächsten Erzeugen diesen Versuch ersetzen (und ohne neue Datei dessen Material nehmen)
  useEffect(() => {
    if (ergebnis?.status === "fehler" || ergebnis?.status === "abgebrochen") setVonId(ergebnis.id);
  }, [ergebnis?.id, ergebnis?.status]);
  // Fertig und noch im letzten Schritt: direkt zur neuen Seite wie früher (in einem anderen Schritt bleibt die Meldung «Fertig»)
  const ergebnisSeite = ergebnis?.status === "fertig" ? ergebnis.page_id : null;
  useEffect(() => {
    if (ergebnisSeite && step === 4) router.push(`/app/seiten/${ergebnisSeite}`);
    // nur beim Eintreffen des Ergebnisses, nicht bei jedem Schrittwechsel danach
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ergebnisSeite]);
  const exhausted = !reicht(current, KOSTEN_SEITE);
  const currentRest = restKontingent(current);
  const typName = label(TYP, s.typ);
  const zugangNamen = zugangOptionen(s.diffart, s.eigeneBerufsfelder).filter((o) => s.zugaenge.includes(o.v)).map((o) => o.name);
  const materialTeile = [
    gewaehltesBild ? `Bild «${gewaehltesBild.title}»` : null,
    dateiName || vorDatei?.name || (s.material.trim() ? "Textauszug" : null),
  ].filter(Boolean);
  const materialText = materialTeile.length ? materialTeile.join(" + ") : s.thema.trim() ? "Nur Thema, ohne Datei" : "Noch nichts angegeben";
  const niveauOpts = s.bild > 0 ? [...NIVEAU, BESCHRIFTEN] : NIVEAU;
  const erzeugenText = busy ? "Wird gestartet …" : `${typName} erzeugen`;

  return (
    <form onSubmit={submit} noValidate>
      <ol className="wsteps" aria-label="Schritte">
        {STEPS.map((name, i) => {
          const n = i + 1;
          const state = n < step ? "done" : n === step ? "cur" : "todo";
          return (
            <li key={name} className={state} aria-current={n === step ? "step" : undefined}>
              <button type="button" onClick={() => go(n)} disabled={busy}>
                <span className="n" aria-hidden="true">
                  {n < step ? (
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12l5 5 9-10" /></svg>
                  ) : n}
                </span>
                <span><span className="sr">Schritt {n}{n < step ? ", erledigt" : ""}: </span>{name}</span>
              </button>
            </li>
          );
        })}
      </ol>

      {error && <div className="msg err" role="alert" style={{ marginTop: "1.25rem" }}>{error}</div>}
      {aktiv && (
        <div className="erz-lauf">
          <AuftragLauf key={aktiv.id} id={aktiv.id} text={`«${aktiv.titel}» wird erzeugt …`} fortschritt={aktiv.fortschritt} sekunden={aktiv.sekunden} art="erzeugen"
            onEnde={() => setBeendet((b) => [...b, aktiv.id])} />
          <p className="small-note">Du kannst hier bleiben, die Seite verlassen oder dich abmelden, die Erzeugung läuft weiter. Die fertige Seite liegt danach in deiner <a href="/app/seiten">Sammlung</a>. Pro Person läuft eine Erzeugung aufs Mal.</p>
        </div>
      )}
      {ergebnis?.status === "fertig" && ergebnis.page_id && (
        <div className="msg ok erz-ergebnis" role="status">
          <span><b>Fertig:</b> «{ergebnis.titel}»</span>
          <a className="btn small" href={`/app/seiten/${ergebnis.page_id}`}>Seite öffnen</a>
        </div>
      )}
      {ergebnis?.status === "abgebrochen" && (
        <div className="msg err" role="status"><b>Erzeugung abgebrochen.</b> Deine Angaben sind noch da: Ändere bei Bedarf etwas und erzeuge nochmals.</div>
      )}
      {ergebnis?.status === "fehler" && (
        <div className="msg err" role="alert"><b>Erzeugen fehlgeschlagen.</b> {ergebnis.fehler} Deine Angaben sind noch da: Ändere bei Bedarf etwas und erzeuge nochmals.</div>
      )}
      {!aktiv && !ergebnis && vorlage && vonId === vorlage.id && (
        <div className="msg err" role="status">
          {vorlage.fehler === "Abgebrochen." ? <b>Dieser Versuch wurde abgebrochen.</b> : <><b>Dieser Versuch ist fehlgeschlagen.</b> {vorlage.fehler}</>} Alle Angaben{vorlage.dateiName ? " und die Datei" : ""} sind übernommen: Ändere bei Bedarf etwas und erzeuge nochmals.
        </div>
      )}

      {!aktiv && !ergebnis && entwurf && (
        <div className="msg ok" role="status">
          <b>Entwurf aus dem Assistenten übernommen.</b> Prüfe Fach und Zielstufe. Kernaufgabe und Zugänge stehen unter «Aufgaben beschreiben», dort kannst du sie ändern.
        </div>
      )}

      <div className="wiz">
        <div className="wiz-main">

          {/* Schritt 1: Material */}
          <div hidden={step !== 1}>
            <fieldset className="fs">
              <legend>Material</legend>
              <p className="fs-lead">Wähle ein Bild, lade eine Datei hoch oder füge einen Textauszug ein; Bild und Datei lassen sich kombinieren. Ein Thema allein genügt auch, dann wählt die KI passende Inhalte.</p>
              <label htmlFor="thema">{pruefung ? "Prüfungsthema (optional, leer = der ganze Stoff aus dem Material)" : spiel ? "Spielthema (optional, leer = Begriffe und Regeln aus dem Material)" : "Thema (optional, leer = KI wählt aus dem Material)"}</label>
              <input id="thema" value={s.thema} onChange={(e) => set("thema", e.target.value)} disabled={busy} placeholder={pruefung ? "z. B. Semesterprüfung Statistik" : spiel ? "z. B. Fachbegriffe Anatomie" : "z. B. Dosisberechnung"} />
              {bilder.length > 0 && (
                <>
                  <span className="file-label" id="l-bild">Bild (optional)</span>
                  <div className="file-pick">
                    <button type="button" id="b-bild" className="file-btn" ref={bildPickRef} onClick={() => bildWahlRef.current?.showModal()} disabled={busy}
                      aria-haspopup="dialog" aria-labelledby="l-bild b-bild" aria-describedby="n-bild">{gewaehltesBild ? "Anderes Bild" : "Bild wählen"}</button>
                    <span className="file-chosen">
                      {gewaehltesBild && <img className="file-thumb" src={`/app/bilder/${gewaehltesBild.id}/jpg?v=${gewaehltesBild.v}`} alt="" />}
                      <span id="n-bild" className="file-name">{gewaehltesBild ? gewaehltesBild.title : "Kein Bild ausgewählt"}</span>
                      {gewaehltesBild && (
                        <button type="button" className="file-x" onClick={() => { setBild(0); bildPickRef.current?.focus(); }} disabled={busy}
                          aria-label={`Bild «${gewaehltesBild.title}» entfernen`} title="Bild entfernen">×</button>
                      )}
                    </span>
                  </div>
                  {gewaehltesBild && (
                    <p className="fs-note">
                      {gewaehltesBild.svg ? "Exakte Zeichnung: Die KI liest Formen, Werte und Beschriftungen aus der Zeichnung." : "Die KI schaut sich das Bild beim Erzeugen an."}{" "}
                      {lernseite ? "Es kommt als Bildaufgabe in die Seite und wird dafür per Bildlink freigegeben (ohne Login erreichbar)." : "Bei diesem Typ dient es nur als Material und wird nicht in die Seite eingebaut."}
                    </p>
                  )}
                  <BildWahl dialogRef={bildWahlRef} bilder={bilder} gewaehlt={s.bild} onPick={setBild} />
                </>
              )}
              {/* Natives Dateifeld versteckt: nur der Knopf öffnet die Auswahl, nicht das ganze Feld oder die Beschriftung */}
              <span className="file-label" id="l-datei">{pruefung ? "Prüfungsstoff" : spiel ? "Spielinhalt" : "Material"}: Datei (PDF, Word, PowerPoint, Text, höchstens {mb(MAX_UPLOAD_BYTES)} MB{gewaehltesBild ? "; das Bild zählt nicht dazu" : ""})</span>
              <input id="datei" type="file" ref={fileRef} accept=".pdf,.docx,.pptx,.txt,.md" hidden onChange={dateiGewaehlt} />
              <div className="file-pick">
                <button type="button" id="b-datei" className="file-btn" ref={pickRef} onClick={() => fileRef.current?.click()} disabled={busy}
                  aria-labelledby="l-datei b-datei" aria-describedby={dateiFehler ? "n-datei datei-fehler" : "n-datei"}>Datei auswählen</button>
                <span className="file-chosen">
                  <span id="n-datei" className="file-name">{dateiName || (vorDatei ? `${vorDatei.name} (aus dem letzten Versuch, ${vorDatei.zeichen.toLocaleString("de-CH")} Zeichen Text)` : "Keine Datei ausgewählt")}</span>
                  {dateiName && <button type="button" className="file-x" onClick={dateiEntfernen} disabled={busy} aria-label={`Datei «${dateiName}» entfernen`} title="Datei entfernen">×</button>}
                  {!dateiName && vorDatei && <button type="button" className="file-x" onClick={() => setVorDatei(null)} disabled={busy} aria-label={`Datei «${vorDatei.name}» entfernen`} title="Datei entfernen">×</button>}
                </span>
              </div>
              {dateiFehler && <div id="datei-fehler" className="msg err" role="alert">{dateiFehler}</div>}
              <label htmlFor="material">… oder Themenbeschreibung / Textauszug</label>
              <textarea id="material" rows={5} value={s.material} onChange={(e) => set("material", e.target.value)} disabled={busy} placeholder="Wird ignoriert, wenn eine Datei hochgeladen ist." />
            </fieldset>
          </div>

          {/* Schritt 2: Was entsteht */}
          <div hidden={step !== 2}>
            <fieldset className="fs">
              <legend>Was soll entstehen?</legend>
              <div className="field-head" style={{ marginTop: 0 }}>
                <p className="fs-lead" style={{ flex: 1 }}>Wähle den Typ. Aus demselben Material kann jeder der fünf Typen entstehen.</p>
                <InfoKreis id="info-typ" title="Was soll entstehen?" items={infoItems(INFO.typ, TYP)} note={INFO.typ.note} />
              </div>
              <div className="types" role="radiogroup" aria-label="Was soll entstehen?">
                {TYP.map(([v, l]) => (
                  <button type="button" key={v} role="radio" aria-checked={s.typ === v} className={`type${s.typ === v ? " on" : ""}`} onClick={() => set("typ", v)} disabled={busy}>
                    <b>{l}</b>
                    <span>{TYP_KURZ[v]}</span>
                  </button>
                ))}
              </div>
              <p className="fs-note">
                {pruefung
                  ? "Aus dem Prüfungsstoff entstehen drei Teile: Lernziele checken, Übungsprüfung mit Timer und Note, Lücken schliessen mit Lernplan. Dazu ein Lehrpersonen-Bereich mit Lösungen und Punkteschlüssel."
                  : spiel
                    ? "Vier Levels (Erkennen, Erinnern, Anwenden, Meistern) mit 24 bis 28 Aufgaben aus dem Material, Punkten, Serie, Leben und Bestleistung. Dazu die Aufgabenliste für die Lehrperson."
                    : hilfe
                      ? "Merkblatt auf einer A4-Seite, 16 bis 24 Lernkarten zum Umdrehen mit Gewusst/Nochmals, Glossar mit Suche. Alles druckbar. Mit «vereinfachte Sprache» oder «zweisprachig» auch als Nachteilsausgleich."
                      : arbeitsblatt
                        ? "Ein Arbeitsblatt zum Austeilen: Kernaufgabe und Zugänge untereinander, jeder Zugang auf einer neuen Seite, mit Platz zum Bearbeiten und Lösungsblatt. Als Word herunterladen oder drucken."
                        : "Eine Kernaufgabe mit mehreren Zugängen, Selbstkontrolle und Lehrpersonen-Bereich."}
              </p>
              {gewaehltesBild && !lernseite && (
                <p className="fs-note">Das gewählte Bild dient hier nur als Material: Die KI nutzt seinen Inhalt, eingebaut wird es nur in Lernseite und Arbeitsblatt.</p>
              )}
              {s.typ === "lernseite" && designs.length > 1 && (
                <>
                  <FieldHead label="Design" />
                  <DesignWahl designs={designs} value={s.design} onPick={(v) => set("design", v)} disabled={busy} />
                  <p className="fs-note">{istSchritte(s.design)
                    ? "Hat einen eigenen Aufbau: Die Lernenden arbeiten Schritt für Schritt. Ein gewähltes Bild steht gross im Einstieg. Dieses Design lässt sich später auf der Seite nicht wechseln."
                    : "Bestimmt Farben, Schriften und die Form von Knöpfen und Reitern. Inhalt und Aufbau bleiben gleich, und du kannst das Design später auf der Seite noch wechseln (ausser zu «Schritt für Schritt»)."}</p>
                </>
              )}
              {pruefung && (
                <>
                  <FieldHead label="Dauer der Übungsprüfung" />
                  <Seg label="Dauer der Übungsprüfung" value={s.dauer} opts={DAUER} onPick={(v) => set("dauer", v)} disabled={busy} />
                  <p className="fs-note">20 Minuten entsprechen 20 Punkten, 30 Minuten 30 Punkten, 45 Minuten 40 Punkten. Note nach Schweizer Skala, 60 Prozent ergibt eine 4.</p>
                </>
              )}
            </fieldset>
          </div>

          {/* Schritt 3: Einstellungen */}
          <div hidden={step !== 3}>
            <div className="presets">
              <span className="small-note">Schnellstart:</span>
              {presets.map((p) => <button type="button" key={p.id} className="btn small ghost" onClick={() => applyPreset(p)} disabled={busy}>{p.label}</button>)}
            </div>

            <fieldset className="fs">
              <legend>Rahmen</legend>
              <div className="form-grid">
                <div><label htmlFor="fach">Fach / Kontext *</label><input id="fach" value={s.fach} onChange={(e) => set("fach", e.target.value)} required aria-required="true" disabled={busy} placeholder="z. B. Mathematik" /></div>
                <div><label htmlFor="stufe">Zielstufe *</label><input id="stufe" value={s.stufe} onChange={(e) => set("stufe", e.target.value)} required aria-required="true" disabled={busy} placeholder="z. B. Berufsmaturität" /></div>
              </div>
              <FieldHead label="Sprache" info={<InfoKreis id="info-sprache" title="Sprache" items={infoItems(INFO.sprache, SPRACHE)} />} />
              <Seg label="Sprache" value={s.sprache} opts={SPRACHE} onPick={(v) => set("sprache", v)} disabled={busy} />
              {s.sprache === "zweisprachig" && (
                <>
                  <label htmlFor="zweitsprache">Zweite Sprache</label>
                  <input id="zweitsprache" value={s.zweitsprache} onChange={(e) => set("zweitsprache", e.target.value)} disabled={busy} placeholder="z. B. Portugiesisch" />
                </>
              )}
              <label htmlFor="extra">Zusatzwunsch (optional)</label>
              <input id="extra" value={s.extra} onChange={(e) => set("extra", e.target.value)} disabled={busy} placeholder={pruefung ? "z. B. ohne Taschenrechner, Schwerpunkt Formeln" : spiel ? "z. B. nur Fachbegriffe, Zeitlimit pro Aufgabe" : "z. B. Beispiel aus der Hotellerie"} />
            </fieldset>

            {lernseite && (
              <fieldset className="fs">
                <legend>Zugänge</legend>
                <p className="fs-lead">Eine Kernaufgabe, mehrere Wege. Wonach unterscheiden sich die Zugänge?</p>
                <FieldHead label="Differenzierungsart" info={<InfoKreis id="info-diffart" title="Differenzierungsart" items={infoItems(INFO.diffart, DIFFART)} note={INFO.diffart.note} />} />
                <Seg
                  label="Differenzierungsart" value={s.diffart} opts={DIFFART} disabled={busy}
                  onPick={(v) => setS((p) => (p.diffart === v ? p : { ...p, diffart: v as DiffartWahl, zugaenge: defaultZugaenge(v as DiffartWahl) }))}
                />
                <FieldHead
                  label="Zugänge (Mehrfachauswahl, mindestens einer)"
                  info={<InfoKreis id="info-zugaenge" title="Zugänge" items={zugangOptionen(s.diffart, s.eigeneBerufsfelder).map((o) => [o.name, o.info])} note={INFO.zugaenge.note} />}
                />
                <ZugangWahl
                  diffart={s.diffart} gewaehlt={s.zugaenge} eigene={s.eigeneBerufsfelder} disabled={busy}
                  onChange={(zugaenge, eigeneBerufsfelder) => setS((p) => ({ ...p, zugaenge, eigeneBerufsfelder }))}
                />
              </fieldset>
            )}

            {lernseite && (
              <fieldset className="fs">
                <legend>Unterricht</legend>
                <FieldHead first label="Sozialform (Mehrfachauswahl, mindestens eine)" info={<InfoKreis id="info-sozialform" title="Sozialform" items={infoItems(INFO.sozialform, SOZIAL)} note={INFO.sozialform.note} />} />
                <MultiSeg label="Sozialform" value={s.sozialformen} opts={SOZIAL} onChange={(v) => set("sozialformen", v)} disabled={busy} />
                <FieldHead label="Anforderungsniveau" info={<InfoKreis id="info-niveau" title="Anforderungsniveau" items={infoItems(INFO.niveau, niveauOpts)} />} />
                <Seg label="Anforderungsniveau" value={s.niveau} opts={niveauOpts} onPick={(v) => { set("niveau", v); if (v === "beschriften") setFeinOffen(true); }} disabled={busy} />
                <FieldHead label="Twist" info={<InfoKreis id="info-twist" title="Twist" items={infoItems(INFO.twist, TWIST)} note={INFO.twist.note} />} />
                <Seg label="Twist" value={s.twist} opts={TWIST} onPick={(v) => set("twist", v)} disabled={busy} />
                <details className="fein" open={feinOffen} onToggle={(e) => setFeinOffen(e.currentTarget.open)}>
                  <summary>Feinsteuerung: Aufgaben und Formeln</summary>
                  {s.niveau === "beschriften" && s.bild > 0 && (
                    <>
                      <label htmlFor="teile">Teile zum Beschriften (optional, leer = KI wählt 4 bis 8 Teile)</label>
                      <input id="teile" value={s.teile} maxLength={MAX_TEILE_LEN} onChange={(e) => set("teile", e.target.value)} disabled={busy}
                        placeholder="z. B. Kolben, Zylinder, Einlassventil, Zündkerze" aria-describedby="teile-note" />
                      <p className="fs-note" id="teile-note">Mit Komma trennen. Jedes Teil bekommt im Bild einen nummerierten Pfeil.</p>
                    </>
                  )}
                  <label htmlFor="aufgaben">Anzahl Aufgaben pro Zugang (leer = KI entscheidet)</label>
                  <input id="aufgaben" type="number" min={1} max={12} step={1} inputMode="numeric" value={s.aufgaben} onChange={(e) => set("aufgaben", e.target.value)} disabled={busy} placeholder="automatisch" style={{ maxWidth: "9rem" }} />
                  <label htmlFor="aufgabenText">Aufgaben beschreiben</label>
                  <textarea id="aufgabenText" rows={entwurf ? 9 : 3} maxLength={2000} value={s.aufgabenText} onChange={(e) => set("aufgabenText", e.target.value)} disabled={busy} placeholder="z. B. 1. Dichte aus Masse und Volumen berechnen, 2. Stoffe anhand der Dichte bestimmen, 3. Fehler in einer Rechnung finden" />
                  <label className="check" style={{ marginTop: ".8rem", fontWeight: 400, minHeight: 44 }}>
                    <input type="checkbox" checked={s.latex} onChange={(e) => set("latex", e.target.checked)} disabled={busy} />
                    Formeln in LaTeX (für Mathematik und Physik)
                  </label>
                </details>
              </fieldset>
            )}

            <fieldset className="fs">
              <legend>KI</legend>
              <div className="kis" role="radiogroup" aria-label="KI wählen">
                {providers.map((p) => {
                  const rest = p.limit === null ? "ohne Limit" : `${kontZahl(restKontingent(p) ?? 0)} von ${p.limit} übrig`;
                  return (
                    <button type="button" key={p.id} role="radio" aria-checked={s.provider === p.id} className={`ki${s.provider === p.id ? " on" : ""}`} onClick={() => set("provider", p.id)} disabled={busy} title={p.model}>
                      <b>{p.label}</b>
                      <small>{rest}</small>
                    </button>
                  );
                })}
              </div>
              {isAdmin && (
                <>
                  <label htmlFor="modell">Modell (nur Admin, für Modelltests; leer = Standard)</label>
                  <input id="modell" value={s.modell} onChange={(e) => set("modell", e.target.value)} disabled={busy} placeholder={current.model} />
                  <p className="fs-note">Exakter Modellname des gewählten Anbieters. Bei falschem Namen zeigt die Fehlermeldung die gültigen Namen.</p>
                </>
              )}
            </fieldset>
          </div>

          {/* Schritt 4: Erzeugen */}
          <div hidden={step !== 4}>
            <fieldset className="fs">
              <legend>Erzeugen</legend>
              <p className="fs-lead">
                Prüfe deine Angaben in der Zusammenfassung. Mit «{typName} erzeugen» geht der Auftrag an {current.label}. Oben siehst du dann den Stand; die fertige Seite liegt danach in deiner Sammlung.
              </p>
              <p className="fs-note">Die Erzeugung läuft im Hintergrund weiter: Du kannst das Fenster schliessen oder dich abmelden. Dauer: Lernseite ein bis drei Minuten, Prüfungsvorbereitung bis zu acht Minuten.</p>
              {aktiv && (
                <p className="fs-note" style={{ color: "var(--err)" }}>
                  Gerade läuft schon eine Erzeugung («{aktiv.titel}»). Sobald sie fertig ist, kannst du die nächste starten.
                </p>
              )}
              {current.limit !== null && (
                <p className="fs-note" style={{ color: exhausted ? "var(--err)" : undefined }}>
                  Diesen Monat {kontZahl(current.used)} von {current.limit} Lernseiten mit {current.label} verbraucht (Nachbessern zählt 0.2).
                  {exhausted ? (currentRest ? ` Der Rest von ${kontZahl(currentRest)} reicht nicht mehr für eine neue Seite, nur noch fürs Nachbessern. Am Monatsersten wird das Kontingent zurückgesetzt.` : " Das Kontingent ist aufgebraucht und wird am Monatsersten zurückgesetzt.") : ""}
                </p>
              )}
              <button type="button" className="prompt-link" aria-expanded={promptOpen} aria-controls="generierter-prompt" onClick={() => setPromptOpen((o) => !o)}>
                {promptOpen ? "Generierten Prompt ausblenden" : "Generierter Prompt"}
              </button>
              {promptOpen && <PromptVorschau s={s} hatDatei={!!dateiName || !!vorDatei} bild={gewaehltesBild} />}
            </fieldset>
          </div>
        </div>

        <aside className="sum" aria-label="Zusammenfassung">
          <h2>Deine Seite</h2>
          <dl>
            <div><dt>Material</dt><dd>{materialText}</dd></div>
            {s.thema.trim() && <div><dt>Thema</dt><dd>{s.thema.trim()}</dd></div>}
            <div><dt>Typ</dt><dd>{typName}{pruefung ? ` · ${s.dauer} Minuten` : ""}</dd></div>
            {s.typ === "lernseite" && designs.length > 1 && <div><dt>Design</dt><dd>{designs.find((d) => d.id === s.design)?.name ?? s.design}</dd></div>}
            <div><dt>Rahmen</dt><dd>{rahmenFehlt ? "Fach und Zielstufe fehlen noch" : `${s.fach.trim()} · ${s.stufe.trim()}`}</dd></div>
            {lernseite && <div><dt>Zugänge</dt><dd>{label(DIFFART, s.diffart)}: {zugangNamen.join(", ")}</dd></div>}
            {lernseite && <div><dt>Sozialform</dt><dd>{s.sozialformen.map((v) => label(SOZIAL, v)).join(", ")}</dd></div>}
            <div><dt>Sprache</dt><dd>{label(SPRACHE, s.sprache)}{s.sprache === "zweisprachig" && s.zweitsprache.trim() ? ` (${s.zweitsprache.trim()})` : ""}</dd></div>
            <div><dt>KI</dt><dd>{current.label}</dd></div>
          </dl>
          <div className="sum-note">
            Verbraucht 1 Seite von {current.label}.{" "}
            {current.limit === null ? "Als Admin ohne Limit." : exhausted ? "Das Kontingent reicht nicht mehr." : `Danach: ${kontZahl((currentRest ?? 0) - KOSTEN_SEITE)} übrig.`}
          </div>
          <div className="sum-actions">
            {step < 4 ? (
              <button type="button" className="btn terra" onClick={() => go(step + 1)}>Weiter zu «{STEPS[step]}»</button>
            ) : (
              <button type="submit" className="btn terra" disabled={busy || exhausted || !!aktiv}>{erzeugenText}</button>
            )}
            {step > 1 && <button type="button" className="sum-back" onClick={() => go(step - 1)} disabled={busy}>Zurück zu «{STEPS[step - 2]}»</button>}
          </div>
        </aside>
      </div>
    </form>
  );
}
