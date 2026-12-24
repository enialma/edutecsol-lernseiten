// «Als Word»: die letzte Antwort eines eigenen Gesprächs als schlichtes, anpassbares Word-Dokument.
import { Document, Packer, Paragraph, TextRun } from "docx";
import { auth } from "@/auth";
import { getGespraech } from "@/lib/assistent";
import { botVon } from "@/lib/assistenten";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth();
  if (!session?.user?.id) return new Response("Nicht angemeldet.", { status: 401 });
  const { id } = await params;
  const g = await getGespraech(Number(id), Number(session.user.id));
  const antwort = g?.nachrichten.filter((n) => n.role === "assistant").at(-1)?.content;
  if (!g || !antwort) return new Response("Nicht gefunden.", { status: 404 });

  const name = botVon(g.bot)?.name ?? "Assistent";
  const doc = new Document({
    creator: "lernwege.edutecsol.ch",
    title: name,
    styles: { default: { document: { run: { font: "Arial", size: 22 } } } },
    sections: [{
      properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 1134, right: 1134, bottom: 1134, left: 1134 } } },
      children: [
        new Paragraph({ children: [new TextRun({ text: name, bold: true, size: 32 })], spacing: { after: 240 } }),
        // Leerzeile = neuer Absatz, einfacher Umbruch bleibt ein Umbruch
        ...antwort.split(/\n{2,}/).map((absatz) => new Paragraph({
          spacing: { after: 160, line: 288 },
          children: absatz.split("\n").map((zeile, i) => new TextRun({ text: zeile, break: i ? 1 : undefined })),
        })),
      ],
    }],
  });
  const buf = await Packer.toBuffer(doc);
  return new Response(new Uint8Array(buf), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "Content-Disposition": `attachment; filename="${name.toLowerCase().replace(/ü/g, "ue").replace(/[^a-z0-9]+/g, "-")}-${g.id}.docx"`,
      "Cache-Control": "private, no-store",
    },
  });
}
