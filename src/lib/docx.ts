import "server-only";
import { AlignmentType, Document, ExternalHyperlink, Footer, Header, LevelFormat, Packer, PageNumber, Paragraph, Table, TableCell, TableRow, TextRun, WidthType, type ParagraphChild } from "docx";
import type { Nodes, PhrasingContent, RootContent } from "mdast";
import remarkGfm from "remark-gfm";
import remarkParse from "remark-parse";
import { unified } from "unified";

type Formato = { bold?: boolean; italics?: boolean; strike?: boolean };
const LETRA = "Arial";

function enLinea(nodos: PhrasingContent[], f: Formato = {}): ParagraphChild[] {
  return nodos.flatMap((n): ParagraphChild[] => {
    switch (n.type) {
      // Los datos por completar salen resaltados para que no se escapen en la revisión.
      case "text": return n.value.split(/(\[COMPLETAR[^\]]*\])/).filter(Boolean).flatMap((t) => t.split("\n").map((renglon, i) => new TextRun({ text: renglon, ...(i ? { break: 1 } : {}), ...f, ...(t.startsWith("[COMPLETAR") ? { highlight: "yellow" as const } : {}) })));
      case "strong": return enLinea(n.children, { ...f, bold: true });
      case "emphasis": return enLinea(n.children, { ...f, italics: true });
      case "delete": return enLinea(n.children, { ...f, strike: true });
      case "link": return /^https?:/.test(n.url) ? [new ExternalHyperlink({ link: n.url, children: enLinea(n.children, f) })] : enLinea(n.children, f);
      case "break": return [new TextRun({ break: 1 })];
      case "inlineCode": return [new TextRun({ text: n.value, ...f })];
      default: return "children" in n ? enLinea(n.children as PhrasingContent[], f) : [];
    }
  });
}

/** Convierte el Markdown del borrador en un .docx con formato forense: carta, Arial 12, justificado. */
export async function aWord(markdown: string, titulo: string, aprobado: boolean): Promise<Buffer> {
  const arbol = unified().use(remarkParse).use(remarkGfm).parse(markdown);
  // Cada lista numerada necesita su propia instancia para volver a empezar en 1.
  const listas: { ref: string; inicio: number }[] = [];
  const bloques = (nodos: RootContent[], sangria = 0): (Paragraph | Table)[] =>
    nodos.flatMap((n: Nodes): (Paragraph | Table)[] => {
      const indent = sangria ? { left: sangria } : undefined;
      switch (n.type) {
        case "heading": return [new Paragraph({ children: enLinea(n.children, { bold: true }), alignment: n.depth === 1 ? AlignmentType.CENTER : AlignmentType.LEFT, spacing: { before: 280, after: 140 }, keepNext: true, outlineLevel: n.depth - 1 })];
        case "paragraph": return [new Paragraph({ children: enLinea(n.children), alignment: AlignmentType.JUSTIFIED, indent })];
        case "blockquote": return bloques(n.children, sangria + 567);
        case "list": {
          const nivel = Math.min(sangria / 567, 4);
          const ref = n.ordered ? `n${listas.push({ ref: `n${listas.length}`, inicio: n.start ?? 1 }) - 1}` : "vineta";
          return n.children.flatMap((item) => {
            const [primero, ...resto] = item.children;
            const cabeza = primero?.type === "paragraph" ? enLinea(primero.children) : [];
            return [new Paragraph({ children: cabeza, numbering: { reference: ref, level: nivel }, alignment: AlignmentType.JUSTIFIED }), ...bloques(primero?.type === "paragraph" ? resto : item.children, sangria + 567)];
          });
        }
        case "table": return [new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, rows: n.children.map((r, i) => new TableRow({ tableHeader: i === 0, children: r.children.map((c) => new TableCell({ margins: { top: 60, bottom: 60, left: 100, right: 100 }, children: [new Paragraph({ children: enLinea(c.children, i === 0 ? { bold: true } : {}), spacing: { after: 0 } })] })) })) }), new Paragraph({})];
        case "code": return n.value.split("\n").map((t) => new Paragraph({ children: [new TextRun(t)], indent }));
        default: return [];
      }
    });
  const children = bloques(arbol.children);
  const nivel = (format: (typeof LevelFormat)[keyof typeof LevelFormat], texto: (n: number) => string, inicio = 1) =>
    Array.from({ length: 5 }, (_, i) => ({ level: i, format, text: texto(i + 1), start: i ? 1 : inicio, alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 567 * (i + 1), hanging: 425 } } } }));
  const doc = new Document({
    title: titulo,
    creator: "LexIA",
    styles: { default: { document: { run: { font: LETRA, size: 24 }, paragraph: { spacing: { after: 160, line: 300 } } } } },
    numbering: { config: [{ reference: "vineta", levels: nivel(LevelFormat.BULLET, () => "•") }, ...listas.map((l) => ({ reference: l.ref, levels: nivel(LevelFormat.DECIMAL, (n) => `%${n}.`, l.inicio) }))] },
    sections: [{
      properties: { page: { size: { width: 12240, height: 15840 }, margin: { top: 1701, bottom: 1418, left: 1701, right: 1418 } } },
      ...(aprobado ? {} : { headers: { default: new Header({ children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: "BORRADOR: pendiente de revisión y aprobación por un abogado", bold: true, size: 18, highlight: "yellow" })] })] }) } }),
      footers: { default: new Footer({ children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ children: ["Página ", PageNumber.CURRENT, " de ", PageNumber.TOTAL_PAGES], size: 18 })] })] }) },
      children,
    }],
  });
  return Packer.toBuffer(doc);
}
