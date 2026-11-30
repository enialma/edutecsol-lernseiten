// Öffentliche Liste der verwendeten Open-Source-Software und Schriften (von Hand gepflegt: die wichtigsten Pakete aus
// package.json, ohne reine Hilfspakete). Bei neuen Paketen oder Schriften hier ergänzen.
import Link from "next/link";
import Topbar from "../Topbar";
import Footer from "../Footer";

export const metadata = { title: "Open-Source-Lizenzen – Lernwege EDUTECSOL" };

const STAND = "30. November 2026";

type Eintrag = { name: string; wofuer: string; lizenz: string; url: string };

const SOFTWARE: Eintrag[] = [
  { name: "Next.js", wofuer: "Grundlage der Website (Server und Seiten)", lizenz: "MIT", url: "https://nextjs.org" },
  { name: "React, React DOM", wofuer: "Bedienoberfläche", lizenz: "MIT", url: "https://react.dev" },
  { name: "Auth.js (NextAuth)", wofuer: "Anmeldung", lizenz: "ISC", url: "https://authjs.dev" },
  { name: "Neon Serverless Driver", wofuer: "Verbindung zur Datenbank", lizenz: "MIT", url: "https://github.com/neondatabase/serverless" },
  { name: "Anthropic TypeScript SDK", wofuer: "Anbindung der Text-KI Claude", lizenz: "MIT", url: "https://github.com/anthropics/anthropic-sdk-typescript" },
  { name: "bcrypt.js", wofuer: "Passwörter sicher speichern", lizenz: "BSD-3-Clause", url: "https://github.com/dcodeIO/bcrypt.js" },
  { name: "mammoth", wofuer: "Word-Dateien beim Hochladen lesen", lizenz: "BSD-2-Clause", url: "https://github.com/mwilliamson/mammoth.js" },
  { name: "unpdf (mit PDF.js)", wofuer: "PDF-Dateien beim Hochladen lesen", lizenz: "MIT (PDF.js: Apache-2.0)", url: "https://github.com/unjs/unpdf" },
  { name: "JSZip", wofuer: "PowerPoint-Dateien lesen, SCORM-Pakete erstellen", lizenz: "MIT (wahlweise GPL-3.0)", url: "https://stuk.github.io/jszip/" },
  { name: "node-html-parser", wofuer: "Lernseiten und Zeichnungen verarbeiten", lizenz: "MIT", url: "https://github.com/taoqf/node-html-parser" },
  { name: "node-qrcode", wofuer: "QR-Codes für freigegebene Lernseiten und Gruppen", lizenz: "MIT", url: "https://github.com/soldair/node-qrcode" },
  { name: "PDFKit, fontkit", wofuer: "Exakte Zeichnungen als PDF", lizenz: "MIT", url: "https://pdfkit.org" },
  { name: "SVG-to-PDFKit", wofuer: "Exakte Zeichnungen als PDF", lizenz: "MIT", url: "https://github.com/alafr/SVG-to-PDFKit" },
];

const SCHRIFTEN: Eintrag[] = [
  { name: "Source Serif 4 (Adobe)", wofuer: "Schrift der Website", lizenz: "SIL Open Font License 1.1", url: "https://github.com/adobe-fonts/source-serif" },
  { name: "DejaVu", wofuer: "Schrift in den PDFs der exakten Zeichnungen", lizenz: "Bitstream Vera License (frei)", url: "https://dejavu-fonts.github.io" },
];

function Tabelle({ eintraege, spalte }: { eintraege: Eintrag[]; spalte: string }) {
  return (
    <div className="table-wrap">
      <table>
        <thead><tr><th>{spalte}</th><th>Wofür</th><th>Lizenz</th></tr></thead>
        <tbody>
          {eintraege.map((e) => (
            <tr key={e.name}>
              <td><a href={e.url} rel="noopener" target="_blank"><b>{e.name}</b></a></td>
              <td>{e.wofuer}</td>
              <td>{e.lizenz}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function LizenzenPage() {
  return (
    <>
      <Topbar />
      <main>
        <div className="wrap legal" style={{ maxWidth: 820 }}>
          <p className="kicker">Rechtliches</p>
          <h1>Open-Source-Lizenzen</h1>
          <p className="lead">Lernwege verwendet freie Software und frei lizenzierte Schriften. Wir danken allen, die sie entwickeln und pflegen.</p>

          <h2>Software</h2>
          <Tabelle eintraege={SOFTWARE} spalte="Software" />

          <h2>Schriften</h2>
          <Tabelle eintraege={SCHRIFTEN} spalte="Schrift" />

          <p style={{ marginTop: "1.5rem" }}>
            Die vollständigen Lizenztexte findest du über die Links bei den einzelnen Einträgen. Dazu kommen kleinere Hilfspakete, die
            diese Software selbst verwendet, ebenfalls unter freien Lizenzen.
          </p>
          <p className="small-note">Stand: {STAND}</p>
          <p style={{ marginTop: "2rem" }}><Link href="/">← Zur Startseite</Link> · <Link href="/datenschutz">Datenschutz</Link> · <Link href="/agb">AGB</Link></p>
        </div>
      </main>
      <Footer />
    </>
  );
}
