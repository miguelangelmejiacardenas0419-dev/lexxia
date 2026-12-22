/** Relatoría de la Corte Constitucional: búsqueda por tema y texto de providencias, en vivo. */

const BASE = "https://www.corteconstitucional.gov.co/relatoria";
const AGENTE = "Mozilla/5.0 (compatible; LexIA/0.1; consulta juridica)";
const MAX_BYTES = 12 * 1024 * 1024;

export type ResultadoCorte = { clave: string; url: string; fecha: string | null; tema: string; resumen: string };

const ENTIDADES: Record<string, string> = {
  nbsp: " ", amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", laquo: "«", raquo: "»", ldquo: "“", rdquo: "”", lsquo: "‘", rsquo: "’",
  ndash: "–", mdash: "—", hellip: "…", deg: "°", ordm: "º", ordf: "ª", sect: "§", iquest: "¿", iexcl: "¡", bull: "•", middot: "·", shy: "",
  aacute: "á", eacute: "é", iacute: "í", oacute: "ó", uacute: "ú", ntilde: "ñ", uuml: "ü",
  Aacute: "Á", Eacute: "É", Iacute: "Í", Oacute: "Ó", Uacute: "Ú", Ntilde: "Ñ", Uuml: "Ü",
};

export function textoPlano(html: string): string {
  return html
    .replace(/<(script|style|head)\b[\s\S]*?<\/\1>/gi, " ")
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/<[^>]+>/g, "")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&([a-z]+);/gi, (t, n) => ENTIDADES[n] ?? t)
    .replace(/\s+/g, " ")
    .trim();
}

async function pedir(url: string): Promise<string> {
  const r = await fetch(url, { headers: { "User-Agent": AGENTE }, signal: AbortSignal.timeout(20_000) });
  if (!r.ok) throw new Error(`La relatoría respondió ${r.status}`);
  const datos = new Uint8Array(await r.arrayBuffer());
  if (datos.byteLength > MAX_BYTES) throw new Error("La providencia supera el tamaño admitido");
  const cabecera = new TextDecoder("latin1").decode(datos.subarray(0, 2048));
  const charset = /charset=["']?([\w-]+)/i.exec(`${r.headers.get("content-type")} ${cabecera}`)?.[1] ?? "windows-1252";
  return new TextDecoder(charset.toLowerCase() === "iso-8859-1" ? "windows-1252" : charset).decode(datos);
}

export function leerResultados(html: string): ResultadoCorte[] {
  const salida: ResultadoCorte[] = [];
  for (const fila of html.split(/<tr>/i).slice(1)) {
    const enlace = /href="(https:\/\/www\.corteconstitucional\.gov\.co\/relatoria\/\d{4}\/[^"]+)"[^>]*title="Ver providencia">([^<]+)</i.exec(fila);
    if (!enlace) continue;
    const cuerpo = /<b>TEMA:\s*<\/b>([\s\S]*?)<br\s*\/?>\s*<b>RESUMEN:\s*<\/b>([\s\S]*?)<\/td>/i.exec(fila);
    salida.push({
      url: enlace[1],
      clave: enlace[2].trim(),
      fecha: /<td class="text-center">(\d{4}-\d{2}-\d{2})<\/td>/.exec(fila)?.[1] ?? null,
      tema: textoPlano(cuerpo?.[1] ?? ""),
      resumen: textoPlano(cuerpo?.[2] ?? ""),
    });
  }
  return salida;
}

export async function buscarEnCorte(consulta: string, desde = "1992-01-01", hasta = new Date().toISOString().slice(0, 10), max = 8) {
  const q = new URLSearchParams({
    searchOption: "texto", fini: desde, ffin: hasta, buscar_por: consulta, accion: "search", verform: "si", slop: "1",
    buscador: "buscador", qu: "search_principalMatch", maxprov: String(max), OrderbyOption: "des__score",
  });
  return leerResultados(await pedir(`${BASE}/buscador_new/?${q}`)).slice(0, max);
}

/** Divide la página en párrafos. Devuelve null si la relatoría no tiene esa providencia. */
export function leerProvidencia(html: string): string[] | null {
  const parrafos = [...html.replace(/<(script|style|head)\b[\s\S]*?<\/\1>/gi, " ").matchAll(/<(p|h[1-6]|li)\b[^>]*>([\s\S]*?)<\/\1>/gi)]
    .map((m) => textoPlano(m[2]))
    .filter((t) => t.length > 1);
  // Una providencia inexistente responde 200 con la portada del sitio: se reconoce por su contenido.
  const inicio = parrafos.slice(0, 60).join(" ");
  if (parrafos.length < 10 || !/sentencia|auto/i.test(inicio)) return null;
  return parrafos;
}

export async function descargarProvidencia(url: string): Promise<string[] | null> {
  if (!url.startsWith(`${BASE}/`)) throw new Error("Solo se leen providencias de la relatoría oficial");
  return leerProvidencia(await pedir(url));
}
