/**
 * Verificador de citas: comprueba cada referencia contra los registros oficiales y contra lo que el
 * agente leyó. No usa IA, de modo que un error del modelo no puede convertirse en una cita «verificada».
 */
import type { Sql } from "../db";
import { claveNorma, extraerReferencias, referenciasUnicas, type Referencia } from "./referencias";
import { urlRegistroNorma, urlSentencia } from "./urls";

export type EstadoCita = "consultada" | "respaldada" | "existe" | "no_vigente" | "articulo_dudoso" | "no_encontrada" | "sin_cobertura";

export type CitaVerificada = {
  clave: string;
  texto: string;
  estado: EstadoCita;
  detalle: string;
  url?: string;
  fuente?: string;
};

export type Verificacion = { citas: CitaVerificada[]; literales: { texto: string; encontrada: boolean }[]; revisado: string };

/** Lo mínimo que el verificador necesita saber de una fuente consultada. */
export type FuenteLeida = { etiqueta: string; clave: string; textos: string[]; completa: boolean };

/** Estados que un abogado debe resolver antes de aprobar un escrito. */
export const PENDIENTES: EstadoCita[] = ["no_encontrada", "no_vigente", "articulo_dudoso", "sin_cobertura"];

/** Registro oficial y último artículo de cada código. Sin tope cuando la numeración admite dudas. */
const REGISTRO_CODIGO: Record<string, { tipo: string; numero: string; anio: number; nombre: string; ultimo?: number }> = {
  constitucion_politica_1991: { tipo: "CONSTITUCION POLITICA", numero: "CP", anio: 1991, nombre: "Constitución Política", ultimo: 380 },
  ley_1564_2012: { tipo: "LEY", numero: "1564", anio: 2012, nombre: "Código General del Proceso", ultimo: 627 },
  ley_1437_2011: { tipo: "LEY", numero: "1437", anio: 2011, nombre: "CPACA", ultimo: 309 },
  codigo_sustantivo_trabajo: { tipo: "CODIGO", numero: "SUSTANTIVO DEL TRABAJO", anio: 1951, nombre: "Código Sustantivo del Trabajo", ultimo: 492 },
  ley_0906_2004: { tipo: "LEY", numero: "906", anio: 2004, nombre: "Código de Procedimiento Penal", ultimo: 533 },
  ley_0599_2000: { tipo: "LEY", numero: "599", anio: 2000, nombre: "Código Penal", ultimo: 476 },
  codigo_comercio: { tipo: "DECRETO", numero: "410", anio: 1971, nombre: "Código de Comercio", ultimo: 2038 },
  codigo_civil: { tipo: "LEY", numero: "84", anio: 1873, nombre: "Código Civil", ultimo: 2684 },
  estatuto_tributario: { tipo: "DECRETO", numero: "624", anio: 1989, nombre: "Estatuto Tributario" },
  ley_1098_2006: { tipo: "LEY", numero: "1098", anio: 2006, nombre: "Código de la Infancia y la Adolescencia", ultimo: 217 },
  ley_1480_2011: { tipo: "LEY", numero: "1480", anio: 2011, nombre: "Estatuto del Consumidor", ultimo: 84 },
  ley_1952_2019: { tipo: "LEY", numero: "1952", anio: 2019, nombre: "Código General Disciplinario", ultimo: 265 },
  ley_0769_2002: { tipo: "LEY", numero: "769", anio: 2002, nombre: "Código Nacional de Tránsito", ultimo: 170 },
};
const SLUG_DE_NORMA = new Map(Object.entries(REGISTRO_CODIGO).map(([slug, r]) => [claveNorma(r.tipo, r.numero, r.anio), slug]));

const enLetras = (f: string) => new Intl.DateTimeFormat("es-CO", { dateStyle: "long", timeZone: "UTC" }).format(new Date(f));
/** Identificador en la biblioteca: el del código, si lo es, o uno formado con sus datos. */
export const slugDeNorma = (tipo: string, numero: string, anio: number) =>
  SLUG_DE_NORMA.get(claveNorma(tipo, numero, anio)) ?? `${tipo.toLowerCase().replace(/\s+/g, "_")}_${numero}_${anio}`;

const NO_VIGENTE = /^(derogado|no vigente|declarado (nulo|inexequible)|suspendido provisionalmente|sustituido)$/i;

/** Una misma norma se puede citar por número o por nombre: «Ley 1564 de 2012» y «CGP» son la misma clave. */
export function claveCanonica(r: Referencia): string {
  if (r.clase === "codigo") return r.clave;
  if (r.clase === "norma") {
    const slug = SLUG_DE_NORMA.get(claveNorma(r.tipo, r.numero, r.anio));
    if (slug) return r.articulo ? `${slug}:${r.articulo}` : slug;
  }
  return r.clave;
}

type FilaNorma = { tipo: string; numero: string; anio: number; vigencia: string | null; articulos: number | null; entidad: string | null };

async function comprobarNorma(sql: Sql, tipo: string, numero: string, anio: number, articulo?: string, ultimo?: number, nombre?: string) {
  const url = urlRegistroNorma(tipo, numero, anio);
  const filas = await sql<FilaNorma>("select tipo,numero,anio,vigencia,articulos,entidad from corpus.normas where tipo=$1 and numero=$2 and anio=$3", [tipo, numero, anio]);
  if (!filas.length) {
    if (!["LEY", "DECRETO", "ACTO LEGISLATIVO"].includes(tipo))
      return { estado: "sin_cobertura" as const, detalle: "El registro nacional no cubre de forma completa este tipo de norma. Compruébala en la entidad que la expidió." };
    const [{ ultimo: max }] = await sql<{ ultimo: number | null }>("select max(anio) as ultimo from corpus.normas where tipo=$1 and anio <= extract(year from now())", [tipo]);
    if (!max || anio >= max)
      return { estado: "sin_cobertura" as const, detalle: `Es reciente y el registro puede no incluirla todavía (llega hasta ${max ?? "—"}).` };
    return {
      estado: "no_encontrada" as const,
      detalle: tipo === "DECRETO" ? "No figura en el registro nacional SUIN-Juriscol. Si es un decreto territorial, compruébalo en esa entidad." : "No figura en el registro nacional SUIN-Juriscol. Revisa el número y el año.",
    };
  }
  const caducas = filas.filter((f) => f.vigencia && NO_VIGENTE.test(f.vigencia));
  if (caducas.length === filas.length) return { estado: "no_vigente" as const, detalle: `El registro oficial la marca como «${caducas[0].vigencia}».`, url };
  const n = articulo ? parseInt(articulo, 10) : NaN;
  const conteo = Math.max(...filas.map((f) => f.articulos ?? 0));
  // El conteo del SUIN no siempre coincide con la numeración; por debajo de 10 no es indicativo.
  const tope = ultimo ?? (nombre ? undefined : conteo >= 10 ? conteo : undefined);
  if (tope && n > tope)
    return { estado: "articulo_dudoso" as const, detalle: `La norma existe, pero el artículo ${articulo} supera los ${tope} que se le conocen.`, url };
  const vigencia = filas.find((f) => f.vigencia)?.vigencia;
  const varias = filas.length > 1 ? ` Hay ${filas.length} con ese número y año: confirma la entidad.` : "";
  return { estado: "existe" as const, detalle: `${nombre ? `${nombre}. ` : ""}Figura en el registro oficial${vigencia ? ` como «${vigencia}»` : ", sin dato de vigencia"}.${varias}`, url };
}

async function comprobar(sql: Sql, r: Referencia): Promise<Omit<CitaVerificada, "clave" | "texto">> {
  switch (r.clase) {
    case "norma": {
      const c = REGISTRO_CODIGO[SLUG_DE_NORMA.get(claveNorma(r.tipo, r.numero, r.anio)) ?? ""];
      return comprobarNorma(sql, r.tipo, r.numero, r.anio, r.articulo, c?.ultimo, c?.nombre);
    }
    case "codigo": {
      const c = REGISTRO_CODIGO[r.slug];
      return comprobarNorma(sql, c.tipo, c.numero, c.anio, r.articulo, c.ultimo, c.nombre);
    }
    case "constitucional": {
      if (r.tipo === "A") return { estado: "sin_cobertura", detalle: "Los autos de la Corte Constitucional no están en el registro abierto. Compruébalo en la relatoría." };
      const [s] = await sql<{ fecha: string | null; magistrado: string | null; url: string }>("select fecha::text, magistrado, url from corpus.sentencias where clave=$1", [r.clave]);
      if (s) return { estado: "existe", detalle: `Corte Constitucional${s.fecha ? `, ${enLetras(s.fecha)}` : ""}${s.magistrado ? `, M.P. ${s.magistrado}` : ""}.`, url: s.url };
      const [{ ultima }] = await sql<{ ultima: number | null }>("select max(anio) as ultima from corpus.sentencias");
      if (!ultima || r.anio >= ultima)
        return { estado: "sin_cobertura", detalle: "Es reciente y el registro puede no incluirla todavía. Compruébala en la relatoría.", url: urlSentencia(r.tipo, r.numero, r.sufijo, r.anio) };
      const [otra] = await sql<{ clave: string }>("select clave from corpus.sentencias where numero=$1 and anio=$2 limit 1", [r.numero, r.anio]);
      return { estado: "no_encontrada", detalle: `No figura entre las sentencias de la Corte Constitucional.${otra ? ` Existe la ${otra.clave}: revisa el tipo.` : ""}` };
    }
    case "otra_corte":
      return { estado: "sin_cobertura", detalle: `${r.corporacion} no publica un registro abierto completo. Compruébala en su buscador oficial.` };
  }
}

const normal = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9ñ]+/g, " ").trim();

/** Citas textuales de cierta extensión: si van entre comillas, deben estar en una fuente. */
export function citasLiterales(texto: string): string[] {
  return [...texto.matchAll(/[«“"]([^«»“”"]{40,1200})[»”"]/g)].map((m) => m[1].trim());
}

const literalPresente = (cita: string, corpus: string[]) => {
  // Los abogados abrevian con […] o (…): cada tramo debe aparecer.
  const tramos = cita.split(/\[?\(?(?:\.{3}|…)\)?\]?/).map(normal).filter((t) => t.length > 12);
  return tramos.length > 0 && tramos.every((t) => corpus.some((c) => c.includes(t)));
};

export async function verificarTexto(sql: Sql, texto: string, fuentes: FuenteLeida[] = []): Promise<Verificacion> {
  const leidas = new Map<string, string>();
  const mencionadas = new Map<string, string>();
  for (const f of fuentes) {
    // Un resumen o un resultado de búsqueda respalda la existencia, pero no equivale a haber leído el texto.
    const destino = f.completa ? leidas : mencionadas;
    if (!destino.has(f.clave)) destino.set(f.clave, f.etiqueta);
    for (const t of f.textos) for (const r of extraerReferencias(t)) {
      const k = claveCanonica(r);
      if (!mencionadas.has(k)) mencionadas.set(k, f.etiqueta);
    }
  }

  const citas: CitaVerificada[] = [];
  const vistas = new Set<string>();
  for (const r of referenciasUnicas(texto)) {
    const clave = claveCanonica(r);
    if (vistas.has(clave)) continue;
    vistas.add(clave);
    const base = await comprobar(sql, r);
    const leida = leidas.get(clave), mencion = mencionadas.get(clave);
    // El registro manda sobre lo leído: una norma derogada sigue siendo un aviso aunque aparezca en una fuente.
    if (base.estado === "no_vigente" || base.estado === "articulo_dudoso") citas.push({ clave, texto: r.texto, ...base, fuente: leida ?? mencion });
    else if (leida) citas.push({ clave, texto: r.texto, ...base, estado: "consultada", fuente: leida, detalle: base.estado === "existe" ? base.detalle : "El agente leyó este texto." });
    else if (mencion) citas.push({ clave, texto: r.texto, ...base, estado: "respaldada", fuente: mencion, detalle: `Aparece citada en la fuente ${mencion}. ${base.estado === "existe" ? base.detalle : ""}`.trim() });
    else citas.push({ clave, texto: r.texto, ...base });
  }

  const cuerpo = fuentes.map((f) => normal(f.textos.join(" ")));
  const literales = fuentes.length ? citasLiterales(texto).map((t) => ({ texto: t, encontrada: literalPresente(t, cuerpo) })) : [];
  return { citas, literales, revisado: new Date().toISOString() };
}
