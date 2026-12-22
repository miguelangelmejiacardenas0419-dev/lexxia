import { Document, Packer, Paragraph } from "docx";
import mammoth from "mammoth";
import { describe, expect, it } from "vitest";
import { ErrorArchivo, extraer, fragmentar } from "@/lib/documentos";
import { aWord } from "@/lib/docx";

/** PDF mínimo de una página, con o sin texto. */
function pdf(texto: string) {
  const flujo = texto ? `BT /F1 12 Tf 72 700 Td (${texto}) Tj ET` : "";
  const objetos = ["<</Type/Catalog/Pages 2 0 R>>", "<</Type/Pages/Kids[3 0 R]/Count 1>>", "<</Type/Page/Parent 2 0 R/MediaBox[0 0 612 792]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>", `<</Length ${flujo.length}>>stream\n${flujo}\nendstream`, "<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>"];
  let s = "%PDF-1.4\n";
  const pos = objetos.map((o, i) => { const p = s.length; s += `${i + 1} 0 obj${o}endobj\n`; return p; });
  const x = s.length;
  return Buffer.from(`${s}xref\n0 6\n0000000000 65535 f \n${pos.map((p) => `${String(p).padStart(10, "0")} 00000 n \n`).join("")}trailer<</Size 6/Root 1 0 R>>\nstartxref\n${x}\n%%EOF`, "latin1");
}

describe("lectura de archivos", () => {
  it("lee un PDF y conserva la página", async () => {
    const r = await extraer(pdf("El contrato se firmo en Bogota el dos de marzo del ano pasado."), "a.pdf");
    expect(r).toMatchObject({ estado: "listo", paginas: 1, fragmentos: [{ pagina: 1 }] });
    expect(r.fragmentos[0].texto).toContain("se firmo en Bogota");
  });
  it("reconoce un PDF escaneado", async () => expect(await extraer(pdf(""), "a.pdf")).toMatchObject({ estado: "sin_texto", fragmentos: [] }));
  it("lee texto con tildes en UTF-8 y en windows-1252", async () => {
    for (const c of ["utf8", "latin1"] as const) expect((await extraer(Buffer.from("Acción de tutela", c), "a.txt")).fragmentos[0].texto).toBe("Acción de tutela");
  });
  it.each([["vacío.pdf", Buffer.alloc(0)], ["falso.pdf", Buffer.from("hola")], ["viejo.doc", Buffer.from([0xd0, 0xcf, 0x11, 0xe0])], ["roto.docx", Buffer.from("PK\x03\x04basura")]])("rechaza %s con un mensaje claro", async (n, b) => {
    await expect(extraer(b, n)).rejects.toBeInstanceOf(ErrorArchivo);
  });
  it("rechaza un documento que se expande sin medida", async () => {
    const b = Buffer.alloc(60);
    b.write("PK\x01\x02", 0, "latin1");
    b.writeUInt32LE(3_000_000_000, 24);
    await expect(extraer(Buffer.concat([Buffer.from("PK\x03\x04"), b]), "bomba.docx")).rejects.toThrow(/demasiado grande/);
  });
  it("fragmenta sin perder texto ni exceder el máximo", () => {
    const t = Array.from({ length: 60 }, (_, i) => `${i}. Hecho número ${i} con algo de detalle.`).join("\n\n") + `\n\n${"palabra ".repeat(600)}`;
    const f = fragmentar(t);
    expect(Math.max(...f.map((x) => x.length))).toBeLessThanOrEqual(1400);
    expect(f.join(" ").replace(/\s+/g, " ")).toBe(t.replace(/\s+/g, " ").trim());
  });
});

describe("exportación a Word", () => {
  const leer = async (md: string, ok = true) => mammoth.convertToHtml({ buffer: await aWord(md, "T", ok) }).then((r) => r.value);
  it("conserva títulos, negrillas, listas, tablas y renglones", async () => {
    const h = await leer("# Título\n\nSeñor\n**JUEZ**\nBogotá\n\n1. Uno\n2. Dos\n\n- viñeta\n\n| A | B |\n|---|---|\n| 1 | 2 |");
    for (const x of ["Título", "<strong>JUEZ</strong>", "<br />", "<ol><li>Uno</li><li>Dos</li></ol>", "<ul><li>viñeta</li></ul>", "<table>"]) expect(h).toContain(x);
  });
  it("genera un archivo que se vuelve a leer con el extractor", async () => {
    const r = await extraer(await aWord("Texto del escrito", "T", false), "x.docx");
    expect(r.fragmentos[0].texto).toBe("Texto del escrito");
    expect(await Packer.toBuffer(new Document({ sections: [{ children: [new Paragraph("x")] }] }))).toBeInstanceOf(Buffer);
  });
});
