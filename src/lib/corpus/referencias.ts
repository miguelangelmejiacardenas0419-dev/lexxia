/**
 * Extrae referencias jurídicas colombianas de un texto libre. Sin IA y sin base de datos:
 * es la pieza que decide qué hay que comprobar, así que tiene que ser predecible.
 */

export type TipoNorma = "LEY" | "DECRETO" | "RESOLUCION" | "ACTO LEGISLATIVO" | "ACUERDO" | "CIRCULAR";

export type Referencia =
  | { clase: "norma"; clave: string; texto: string; inicio: number; tipo: TipoNorma; numero: string; anio: number; articulo?: string }
  | { clase: "codigo"; clave: string; texto: string; inicio: number; slug: string; articulo?: string }
  | { clase: "constitucional"; clave: string; texto: string; inicio: number; tipo: "T" | "C" | "SU" | "A"; numero: number; sufijo: string; anio: number }
  | { clase: "otra_corte"; clave: string; texto: string; inicio: number; corporacion: string };

/** Códigos con texto en la biblioteca y las formas en que los abogados los nombran. */
export const CODIGOS_CITABLES: { slug: string; patron: string }[] = [
  { slug: "constitucion_politica_1991", patron: "constituci[oó]n(?:\\s+pol[ií]tica)?(?:\\s+de\\s+colombia)?|carta\\s+pol[ií]tica|C\\.\\s?P\\.|CP" },
  { slug: "ley_1564_2012", patron: "c[oó]digo\\s+general\\s+del\\s+proceso|C\\.\\s?G\\.\\s?(?:del\\s+)?P\\.?|CGP" },
  { slug: "ley_1437_2011", patron: "c[oó]digo\\s+de\\s+procedimiento\\s+administrativo(?:\\s+y\\s+de\\s+lo\\s+contencioso\\s+administrativo)?|C\\.\\s?P\\.\\s?A\\.\\s?C\\.\\s?A\\.?|CPACA" },
  { slug: "codigo_sustantivo_trabajo", patron: "c[oó]digo\\s+sustantivo\\s+del\\s+trabajo|C\\.\\s?S\\.\\s?(?:del\\s+)?T\\.?|CST" },
  { slug: "ley_0906_2004", patron: "c[oó]digo\\s+de\\s+procedimiento\\s+penal|C\\.\\s?P\\.\\s?P\\.?|CPP" },
  { slug: "ley_0599_2000", patron: "c[oó]digo\\s+penal" },
  { slug: "codigo_comercio", patron: "c[oó]digo\\s+de\\s+comercio|C\\.\\s?(?:de\\s+)?Co\\.?" },
  { slug: "codigo_civil", patron: "c[oó]digo\\s+civil|C\\.\\s?C\\.(?!\\s?A)" },
  { slug: "estatuto_tributario", patron: "estatuto\\s+tributario|E\\.\\s?T\\." },
  { slug: "ley_1098_2006", patron: "c[oó]digo\\s+de\\s+(?:la\\s+)?infancia\\s+y\\s+(?:la\\s+)?adolescencia" },
  { slug: "ley_1480_2011", patron: "estatuto\\s+del\\s+consumidor" },
  { slug: "ley_1952_2019", patron: "c[oó]digo\\s+general\\s+disciplinario" },
  { slug: "ley_0769_2002", patron: "c[oó]digo\\s+nacional\\s+de\\s+tr[aá]nsito(?:\\s+terrestre)?" },
];

const ART = "(?:art(?:[ií]culos?|s?\\.)|art[ií]culo)";
const NUM_ART = "(\\d{1,4}(?:[-–]\\d{1,2})?(?:\\s?[A-Z](?![A-Za-zÁÉÍÓÚáéíóú.]))?)\\s*(?:[°º]|o\\b\\.?)?";
/** Lo que puede haber entre "artículo 5" y "de la Ley…": numerales, incisos, literales. */
const ENTRE = "(?:[\\s,]+(?:(?:numeral|num\\.|inciso|inc\\.|literal|lit\\.|par[aá]grafo|par\\.)\\s*[\\w.°º]*[\\s,]*){0,3})?";
const DE = "\\s*,?\\s*(?:del?\\s+(?:la\\s+|el\\s+)?|\\s)";

const PALABRA_NORMA: Record<string, TipoNorma> = {
  ley: "LEY", decreto: "DECRETO", resolucion: "RESOLUCION", "acto legislativo": "ACTO LEGISLATIVO", acuerdo: "ACUERDO", circular: "CIRCULAR",
};

const sinTildes = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "");

export function anioCompleto(corto: string): number {
  const n = Number(corto);
  if (corto.length === 4) return n;
  return n >= 91 ? 1900 + n : 2000 + n;
}

export const normalizarArticulo = (a: string) =>
  a.toUpperCase().replace(/[\s°º.]/g, "").replace("–", "-").replace(/^0+(?=\d)/, "");

export const claveNorma = (tipo: string, numero: string, anio: number) => `${tipo}:${numero.replace(/^0+/, "")}:${anio}`;
export const claveSentencia = (tipo: string, numero: number, sufijo: string, anio: number) =>
  `${tipo}-${String(numero).padStart(3, "0")}${sufijo}/${String(anio % 100).padStart(2, "0")}`;

const NORMA = new RegExp(
  `(?:${ART}\\s*${NUM_ART}${ENTRE}${DE})?` +
    `\\b(ley(?:\\s+estatutaria|\\s+org[aá]nica)?|decreto(?:[\\s-]+ley|\\s+legislativo|\\s+[uú]nico\\s+reglamentario|\\s+reglamentario)?|resoluci[oó]n|acto\\s+legislativo|acuerdo|circular)` +
    `\\s+(?:externa\\s+)?(?:(?:n[uú]mero|no?\\.?|n[°º]\\.?|nro\\.?)\\s*)?(\\d{1,3}(?:\\.\\d{3})|\\d{1,6})\\s*(?:de(?:l)?\\s+(?:\\d{1,2}\\s+de\\s+[a-z]+\\s+de\\s+|a[nñ]o\\s+)?|/|-)\\s*(\\d{4})\\b`,
  "gi",
);

const CONSTITUCIONAL = /(?<![\w-])(SU|T|C|A(?:uto)?)\s?[-–.\s]\s?(\d{1,4})\s?([A-Z])?\s*(?:\/|-|–|\s+de(?:l)?\s+(?:\d{1,2}\s+de\s+[a-z]+\s+de\s+)?)\s*(\d{4}|\d{2})(?![\w/])/g;

const OTRAS: { corporacion: string; patron: RegExp }[] = [
  { corporacion: "Corte Suprema de Justicia", patron: /\b(?:SL|SC|SP|STC|STL|STP|AL|AC|AP|SCL)\s?-?\s?\d{1,6}\s?[-–]\s?(?:19|20)\d{2}\b/g },
  { corporacion: "Consejo de Estado", patron: /\b\d{5}-?\d{2}-?\d{2}-?\d{3}-?\d{4}-?\d{5}-?\d{2}(?:\s?\(\d{4,5}(?:-\d{4})?\))?/g },
];

export function extraerReferencias(texto: string): Referencia[] {
  const refs: Referencia[] = [];
  const ocupado: [number, number][] = [];
  const libre = (i: number, f: number) => !ocupado.some(([a, b]) => i < b && f > a);
  const tomar = (i: number, f: number) => ocupado.push([i, f]);

  for (const m of texto.matchAll(NORMA)) {
    const palabra = sinTildes(m[2].toLowerCase()).replace(/\s+/g, " ");
    const base = Object.keys(PALABRA_NORMA).find((p) => palabra.startsWith(p))!;
    const tipo = PALABRA_NORMA[base];
    const numero = m[3].replace(".", "").replace(/^0+(?=\d)/, "");
    const anio = Number(m[4]);
    if (anio < 1810 || anio > 2100) continue;
    const articulo = m[1] ? normalizarArticulo(m[1]) : undefined;
    const clave = claveNorma(tipo, numero, anio) + (articulo ? `:${articulo}` : "");
    refs.push({ clase: "norma", clave, texto: m[0].trim(), inicio: m.index, tipo, numero, anio, articulo });
    tomar(m.index, m.index + m[0].length);
  }

  for (const { slug, patron } of CODIGOS_CITABLES) {
    const re = new RegExp(`(?:${ART}\\s*${NUM_ART}${ENTRE}${DE})(?:${patron})(?![\\wáéíóú])`, "gi");
    for (const m of texto.matchAll(re)) {
      if (!libre(m.index, m.index + m[0].length)) continue;
      const articulo = normalizarArticulo(m[1]);
      refs.push({ clase: "codigo", clave: `${slug}:${articulo}`, texto: m[0].trim(), inicio: m.index, slug, articulo });
      tomar(m.index, m.index + m[0].length);
    }
  }

  for (const m of texto.matchAll(CONSTITUCIONAL)) {
    if (!libre(m.index, m.index + m[0].length)) continue;
    const tipo = (m[1].startsWith("A") ? "A" : m[1]) as "T" | "C" | "SU" | "A";
    const numero = Number(m[2]);
    const anio = anioCompleto(m[4]);
    if (anio < 1992 || anio > 2100 || numero === 0) continue;
    const sufijo = m[3] ?? "";
    refs.push({ clase: "constitucional", clave: claveSentencia(tipo, numero, sufijo, anio), texto: m[0].trim(), inicio: m.index, tipo, numero, sufijo, anio });
    tomar(m.index, m.index + m[0].length);
  }

  for (const { corporacion, patron } of OTRAS) {
    for (const m of texto.matchAll(patron)) {
      if (!libre(m.index, m.index + m[0].length)) continue;
      refs.push({ clase: "otra_corte", clave: m[0].replace(/\s/g, "").toUpperCase(), texto: m[0], inicio: m.index, corporacion });
      tomar(m.index, m.index + m[0].length);
    }
  }

  return refs.sort((a, b) => a.inicio - b.inicio);
}

/** Una sola entrada por norma o sentencia, conservando la primera aparición. */
export function referenciasUnicas(texto: string): Referencia[] {
  const vistas = new Map<string, Referencia>();
  for (const r of extraerReferencias(texto)) if (!vistas.has(r.clave)) vistas.set(r.clave, r);
  return [...vistas.values()];
}
