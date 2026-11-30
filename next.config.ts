import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // PDF aus exakten Zeichnungen (lib/svg-pdf.ts): Bibliotheken nicht bündeln, Schriften aus assets/fonts mitliefern
  serverExternalPackages: ["pdfkit", "svg-to-pdfkit"],
  outputFileTracingIncludes: {
    "/app/bilder/**": ["./assets/fonts/**"],
  },
  async rewrites() {
    // Die bisherige statische Startseite bleibt unter / erreichbar.
    return [
      { source: "/", destination: "/index.html" },
    ];
  },
  async redirects() {
    // «KI einfach erklärt» ist seit 28.11.2026 ein Lehrmittel der EDUTECSOL Academy auf ki.edutecsol.ch
    return [
      { source: "/ki-einfach", destination: "https://ki.edutecsol.ch/ki-einfach", permanent: true },
      { source: "/ki-einfach/:pfad*", destination: "https://ki.edutecsol.ch/ki-einfach/:pfad*", permanent: true },
    ];
  },
};

export default nextConfig;
