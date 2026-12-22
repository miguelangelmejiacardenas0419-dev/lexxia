import "server-only";

export const MAX_ARCHIVO = 15 * 1024 * 1024;
export const ACEPTA = ".pdf,.docx,.txt";
export type Extraido = { mime: string; estado: "listo" | "sin_texto"; paginas: number | null; fragmentos: { pagina: number | null; texto: string }[] };
export class ErrorArchivo extends Error {}

const limpiar = (t: string) => t.replace(/\u0000/g, "").replace(/\r\n?/g, "\n").replace(/[ \t\u00a0]+/g, " ").replace(/ ?\n ?/g, "\n").replace(/\n{3,}/g, "\n\n").trim();

/** Trozos de tamaño citable, sin partir párrafos salvo que uno solo exceda el máximo. */
export function fragmentar(texto: string, max = 1400): string[] {
  const salida: string[] = [];
  let actual = "";
  const cerrar = () => { if (actual) salida.push(actual); actual = ""; };
  for (const parrafo of limpiar(texto).split(/\n{2,}|\n(?=\s*(?:\d+[.)]|[A-ZÁÉÍÓÚÑ]{4,}))/)) {
    const piezas = parrafo.length <= max ? [parrafo] : (parrafo.match(new RegExp(`[\\s\\S]{1,${max}}(?:[.;]\\s|\\s|$)|[\\s\\S]{1,${max}}`, "g")) ?? []);
    for (const p of piezas.map((x) => x.trim()).filter(Boolean)) {
      if (actual.length + p.length + 2 > max) cerrar();
      actual = actual ? `${actual}\n\n${p}` : p;
    }
  }
  cerrar();
  return salida;
}

/** Suma lo que ocuparía un ZIP descomprimido, según su índice. Evita abrir una bomba de compresión. */
function tamanoZip(b: Buffer) {
  let total = 0;
  for (let i = b.indexOf("PK\x01\x02", 0, "latin1"); i >= 0 && i + 28 <= b.length; i = b.indexOf("PK\x01\x02", i + 46, "latin1")) total += b.readUInt32LE(i + 24);
  return total;
}

/** El tipo se decide por el contenido, no por la extensión ni por lo que declare el navegador. */
export async function extraer(b: Buffer, nombre: string): Promise<Extraido> {
  if (!b.length) throw new ErrorArchivo("El archivo está vacío.");
  if (b.length > MAX_ARCHIVO) throw new ErrorArchivo("El archivo supera los 15 MB.");
  if (b.subarray(0, 1024).includes("%PDF-")) {
    const { extractText, getDocumentProxy } = await import("unpdf");
    let paginas: string[];
    try {
      paginas = (await extractText(await getDocumentProxy(new Uint8Array(b)), { mergePages: false })).text;
    } catch (e) {
      throw new ErrorArchivo(/password/i.test(String(e)) ? "El PDF tiene contraseña. Quítala y vuelve a subirlo." : "No se pudo leer el PDF. Puede estar dañado.");
    }
    const fragmentos = paginas.flatMap((t, i) => fragmentar(t).map((texto) => ({ pagina: i + 1, texto })));
    // Un escaneo sin OCR deja, como mucho, sellos y números de página.
    const letras = fragmentos.reduce((n, f) => n + f.texto.length, 0);
    return { mime: "application/pdf", estado: letras / paginas.length >= 40 ? "listo" : "sin_texto", paginas: paginas.length, fragmentos: letras / paginas.length >= 40 ? fragmentos : [] };
  }
  if (b.subarray(0, 2).toString("latin1") === "PK") {
    if (tamanoZip(b) > 200 * 1024 * 1024) throw new ErrorArchivo("El documento es demasiado grande al abrirlo.");
    try {
      const { value } = await (await import("mammoth")).default.extractRawText({ buffer: b });
      const fragmentos = fragmentar(value).map((texto) => ({ pagina: null, texto }));
      return { mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", estado: fragmentos.length ? "listo" : "sin_texto", paginas: null, fragmentos };
    } catch {
      throw new ErrorArchivo("No es un documento de Word válido (.docx).");
    }
  }
  if (/\.txt$/i.test(nombre)) {
    let t: string;
    try { t = new TextDecoder("utf-8", { fatal: true }).decode(b); } catch { t = new TextDecoder("windows-1252").decode(b); }
    const fragmentos = fragmentar(t).map((texto) => ({ pagina: null, texto }));
    return { mime: "text/plain", estado: fragmentos.length ? "listo" : "sin_texto", paginas: null, fragmentos };
  }
  throw new ErrorArchivo(/\.doc$/i.test(nombre) ? "Los .doc antiguos no se pueden leer. Guárdalo como .docx o PDF." : "Formato no admitido. Sube un PDF, un Word (.docx) o un archivo de texto.");
}
