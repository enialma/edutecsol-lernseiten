// svg-to-pdfkit bringt keine Typen mit; nur was lib/svg-pdf.ts braucht
declare module "svg-to-pdfkit" {
  type Optionen = {
    width?: number; height?: number; preserveAspectRatio?: string; assumePt?: boolean; useCSS?: boolean;
    fontCallback?: (family: string, bold: boolean, italic: boolean, fontOptions: unknown) => string;
    warningCallback?: (warnung: string) => void;
  };
  export default function SVGtoPDF(doc: PDFKit.PDFDocument, svg: string, x?: number, y?: number, options?: Optionen): void;
}
