import "server-only";
import type Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { conFirma, corpus, type Ambito } from "../db";
import { asegurarSentencia, CONSULTA_AMPLIA, leerArticulo, parrafosPertinentes, slugDe } from "../corpus/consultas";
import { buscarEnCorte } from "../corpus/corte";
import { claveNorma, extraerReferencias, normalizarArticulo } from "../corpus/referencias";
import { DOMINIOS_OFICIALES, urlRegistroNorma } from "../corpus/urls";
import { claveCanonica, verificarTexto } from "../corpus/verificador";
import { Analisis, defectos, textoDelAnalisis } from "./analisis";
import type { Tipo } from "./instrucciones";
import type { Fuente, RegistroFuentes } from "./registro";

type Resultado = { contenido: string | Anthropic.Beta.BetaSearchResultBlockParam[]; error?: boolean };
export type Contexto = { ambito: Ambito; casoId: string | null; fuentes: RegistroFuentes; alAnalizar?: (a: Analisis) => void; analisisRevisado?: boolean };
type Herramienta = { nombre: string; descripcion: string; esquema: z.ZodType; paso: (e: never) => string; ejecutar: (e: never, c: Contexto) => Promise<Resultado> };

const definir = <T extends z.ZodType>(h: {
  nombre: string; descripcion: string; esquema: T; paso: (e: z.infer<T>) => string; ejecutar: (e: z.infer<T>, c: Contexto) => Promise<Resultado>;
}): Herramienta => h as unknown as Herramienta;

/** Las etiquetas viajan en «source»; así cada cita nativa de Claude apunta al registro de fuentes. */
const comoResultado = (f: Fuente, bloques: string[]): Anthropic.Beta.BetaSearchResultBlockParam => ({
  type: "search_result",
  source: f.etiqueta,
  title: `${f.etiqueta} · ${f.titulo}`,
  content: bloques.map((text) => ({ type: "text", text })),
  citations: { enabled: true },
});

const NORMAS = [
  definir({
    nombre: "consultar_norma",
    descripcion: "Consulta una norma nacional en el registro oficial SUIN-Juriscol: existencia, vigencia, entidad y materia. Si la norma está en la biblioteca de LexIA, devuelve también el texto del artículo pedido.",
    esquema: z.object({
      tipo: z.enum(["LEY", "DECRETO", "RESOLUCION", "ACTO LEGISLATIVO", "ACUERDO", "CIRCULAR", "CONSTITUCION"]),
      numero: z.string().describe("Solo dígitos; vacío para la Constitución"),
      anio: z.number().int(),
      articulo: z.string().nullable().describe("Número del artículo, p. ej. «82» o «411A»"),
    }),
    paso: (e) => `Consultando ${e.tipo === "CONSTITUCION" ? "la Constitución" : `${e.tipo.toLowerCase()} ${e.numero} de ${e.anio}`}${e.articulo ? `, art. ${e.articulo}` : ""}`,
    async ejecutar(e, { fuentes }) {
      const esCP = e.tipo === "CONSTITUCION";
      const [tipo, numero, anio] = esCP ? ["CONSTITUCION POLITICA", "CP", 1991] : [e.tipo, e.numero.replace(/\D/g, "").replace(/^0+(?=\d)/, ""), e.anio];
      const filas = await corpus<{ entidad: string | null; materia: string | null; vigencia: string | null; articulos: number | null }>(
        "select entidad,materia,vigencia,articulos from corpus.normas where tipo=$1 and numero=$2 and anio=$3 limit 5", [tipo, numero, anio]);
      const nombre = esCP ? "Constitución Política de 1991" : `${tipo[0]}${tipo.slice(1).toLowerCase()} ${numero} de ${anio}`;
      const salida: Anthropic.Beta.BetaSearchResultBlockParam[] = [];
      if (filas.length) {
        const bloques = filas.map((f) =>
          `${nombre}. Vigencia según el registro oficial: ${f.vigencia ?? "sin dato"}. Entidad: ${f.entidad ?? "sin dato"}. Materia: ${f.materia?.replaceAll("|", ", ") ?? "sin dato"}. Artículos registrados: ${f.articulos ?? "sin dato"}.`);
        const f = fuentes.registrar({ tipo: "registro", clave: `registro:${claveNorma(tipo, numero, anio)}`, titulo: `${nombre} — registro SUIN-Juriscol`, url: urlRegistroNorma(tipo, numero, anio), bloques, nota: null });
        salida.push(comoResultado(f, bloques));
      }
      const slug = esCP ? "constitucion_politica_1991" : await slugDe(tipo, numero, anio);
      const articulo = e.articulo && slug ? await leerArticulo(slug, normalizarArticulo(e.articulo)) : undefined;
      if (articulo) {
        const bloques = [`Artículo ${articulo.numero}. ${articulo.epigrafe}`.trim(), ...articulo.bloques, `Estado: ${articulo.estado}. ${articulo.nota_version}`];
        const ref = extraerReferencias(`artículo ${articulo.numero} de la ${esCP ? "Constitución Política" : nombre}`)[0];
        const f = fuentes.registrar({ tipo: "norma", clave: ref ? claveCanonica(ref) : `${slug}:${articulo.numero}`, titulo: `Artículo ${articulo.numero}, ${articulo.corto}`, url: articulo.url, bloques, nota: articulo.nota_version });
        salida.push(comoResultado(f, bloques));
      }
      if (!salida.length) return { contenido: `${nombre} no figura en el registro nacional. No la cites como existente sin comprobarla en otra fuente oficial.` };
      return { contenido: salida };
    },
  }),
];

const JURISPRUDENCIA = [
  definir({
    nombre: "buscar_jurisprudencia",
    descripcion: "Busca sentencias de la Corte Constitucional por tema en su relatoría oficial. Devuelve tema y resumen oficial. Usa de 2 a 6 términos jurídicos, sin datos personales del caso.",
    esquema: z.object({
      consulta: z.string().min(3).max(160),
      desde: z.string().nullable().describe("AAAA-MM-DD o null"),
      hasta: z.string().nullable().describe("AAAA-MM-DD o null"),
    }),
    paso: (e) => `Buscando jurisprudencia: ${e.consulta}`,
    async ejecutar(e, { fuentes }) {
      const fecha = (v: string | null) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : undefined);
      const r = await buscarEnCorte(e.consulta, fecha(e.desde), fecha(e.hasta));
      if (!r.length) return { contenido: "La relatoría no devolvió resultados. Prueba con otros términos o con menos palabras." };
      return {
        contenido: r.map((s) => {
          const ref = extraerReferencias(`Sentencia ${s.clave}`)[0];
          const bloques = [`Sentencia ${s.clave}${s.fecha ? `, ${s.fecha}` : ""}. Tema: ${s.tema || "no indicado"}`, ...(s.resumen ? [`Resumen de la relatoría: ${s.resumen}`] : [])];
          return comoResultado(fuentes.registrar({ tipo: "registro", clave: ref?.clave ?? s.clave, titulo: `Sentencia ${s.clave} (resumen)`, url: s.url, bloques, nota: null }), bloques);
        }),
      };
    },
  }),
  definir({
    nombre: "leer_sentencia",
    descripcion: "Lee el texto oficial de una sentencia de la Corte Constitucional: los párrafos relacionados con la consulta y la parte resolutiva.",
    esquema: z.object({
      sentencia: z.string().describe("Identificador, p. ej. «T-760/08», «C-355/06» o «SU-061/23»"),
      consulta: z.string().min(3).describe("Qué necesitas encontrar en ella"),
    }),
    paso: (e) => `Leyendo la sentencia ${e.sentencia}`,
    async ejecutar(e, { fuentes }) {
      const ref = extraerReferencias(`Sentencia ${e.sentencia}`).find((r) => r.clase === "constitucional");
      if (!ref || ref.clase !== "constitucional") return { contenido: "Identificador no reconocido. Usa el formato T-760/08.", error: true };
      const s = await asegurarSentencia(ref.tipo, ref.numero, ref.sufijo, ref.anio);
      if (!s) return { contenido: `La ${ref.clave} no existe en el registro ni en la relatoría. No la cites.` };
      if (!s.leida) return { contenido: `La ${ref.clave} existe (${s.fecha}, ${s.magistrado}), pero su texto no está disponible en la relatoría. No afirmes qué dice.` };
      const p = await parrafosPertinentes(s.clave, e.consulta);
      if (!p.length) return { contenido: "Ningún párrafo contiene esos términos. Vuelve a intentarlo con otras palabras." };
      const bloques = [`Corte Constitucional, sentencia ${s.clave}, ${s.fecha ?? "sin fecha"}, M.P. ${s.magistrado ?? "sin dato"}, ${s.sala ?? ""}. Extracto de la providencia.`, ...p.map((x) => x.texto)];
      const f = fuentes.registrar({ tipo: "sentencia", clave: s.clave, titulo: `Corte Constitucional, sentencia ${s.clave}`, url: s.url, bloques, nota: null });
      return { contenido: [comoResultado(f, bloques)] };
    },
  }),
];

type Fragmento = { documento_id: string; nombre: string; orden: number; pagina: number | null; texto: string };
const citarFragmentos = (filas: Fragmento[], fuentes: RegistroFuentes) => {
  const porDoc = Map.groupBy(filas, (f) => f.documento_id);
  return [...porDoc].map(([id, fs]) => {
    const bloques = fs.map((f) => f.texto);
    const f = fuentes.registrar({ tipo: "documento", clave: `doc:${id}`, titulo: `Expediente: ${fs[0].nombre}`, url: null, bloques, nota: null });
    return comoResultado(f, bloques);
  });
};

const EXPEDIENTE = [
  definir({
    nombre: "ver_expediente",
    descripcion: "Datos actuales del caso y lista de sus documentos con su identificador. Empieza por aquí cuando la tarea dependa de los hechos.",
    esquema: z.object({}),
    paso: () => "Revisando el expediente",
    async ejecutar(_e, { ambito, casoId, fuentes }) {
      return conFirma(ambito, async (sql) => {
        const [c] = await sql<Record<string, string>>("select titulo,area,radicado,cliente,contraparte,despacho,hechos from casos where id=$1", [casoId]);
        const docs = await sql<{ id: string; nombre: string; paginas: number | null; estado: string }>("select id,nombre,paginas,estado from documentos where caso_id=$1 order by creado_en", [casoId]);
        const v = (x: string | null) => x || "sin registrar";
        const bloques = [
          `Caso: ${c.titulo}. Área: ${c.area}. Radicado: ${v(c.radicado)}. Cliente: ${v(c.cliente)}. Contraparte: ${v(c.contraparte)}. Despacho: ${v(c.despacho)}.`,
          `Hechos registrados por la firma: ${v(c.hechos)}`,
          docs.length ? `Documentos:\n${docs.map((d) => `- ${d.nombre} (id ${d.id}, ${d.paginas ?? "?"} páginas${d.estado === "listo" ? "" : ", sin texto legible: no lo puedes leer"})`).join("\n")}` : "El expediente no tiene documentos.",
        ];
        return { contenido: [comoResultado(fuentes.registrar({ tipo: "documento", clave: `caso:${casoId}`, titulo: `Ficha del caso: ${c.titulo}`, url: null, bloques, nota: null }), bloques)] };
      });
    },
  }),
  definir({
    nombre: "buscar_en_expediente",
    descripcion: "Busca pasajes en los documentos del caso por palabras clave.",
    esquema: z.object({ consulta: z.string().min(2) }),
    paso: (e) => `Buscando en el expediente: ${e.consulta}`,
    async ejecutar(e, { ambito, casoId, fuentes }) {
      const filas = await conFirma(ambito, (sql) =>
        sql<Fragmento>(
          `with q as (select ${CONSULTA_AMPLIA} q) select f.documento_id,d.nombre,f.orden,f.pagina,f.texto from fragmentos f join documentos d on d.id=f.documento_id, q
           where f.caso_id=$2 and f.tsv @@ q.q order by ts_rank_cd(f.tsv,q.q,1) desc limit 12`, [e.consulta, casoId]));
      return { contenido: filas.length ? citarFragmentos(filas, fuentes) : "Ningún documento contiene esos términos." };
    },
  }),
  definir({
    nombre: "leer_documento",
    descripcion: "Lee un documento del caso de principio a fin, por tramos.",
    esquema: z.object({ documento_id: z.string(), desde: z.number().int().min(0).describe("Fragmento inicial; 0 para empezar") }),
    paso: () => "Leyendo un documento del expediente",
    async ejecutar(e, { ambito, casoId, fuentes }) {
      if (!z.uuid().safeParse(e.documento_id).success) return { contenido: "Identificador no válido. Consulta la lista con ver_expediente.", error: true };
      const TRAMO = 40;
      const filas = await conFirma(ambito, (sql) =>
        sql<Fragmento & { total: number }>(
          `select f.documento_id,d.nombre,f.orden,f.pagina,f.texto,(select count(*) from fragmentos where documento_id=$1) total from fragmentos f join documentos d on d.id=f.documento_id
           where f.documento_id=$1 and f.caso_id=$2 and f.orden >= $3 order by f.orden limit ${TRAMO}`, [e.documento_id, casoId, e.desde]));
      if (!filas.length) return { contenido: "No hay más texto en ese documento, o no pertenece a este caso." };
      const [r] = citarFragmentos(filas, fuentes);
      const fin = filas.at(-1)!.orden + 1;
      if (fin < filas[0].total) (r.content as { type: "text"; text: string }[]).push({ type: "text", text: `[Quedan fragmentos: continúa con desde=${fin} de ${filas[0].total}]` });
      return { contenido: [r] };
    },
  }),
];

const REGISTRAR = definir({
  nombre: "registrar_analisis",
  descripcion: "Entrega el análisis del caso terminado. Úsala una sola vez, cuando la investigación esté completa.",
  esquema: Analisis,
  paso: () => "Comprobando el análisis",
  async ejecutar(a, c) {
    const { fuentes, alAnalizar } = c;
    const fallos = defectos(a, (f) => Boolean(fuentes.obtener(f)));
    // Las citas del texto se devuelven una sola vez; si persisten, el abogado las verá marcadas.
    if (!c.analisisRevisado) {
      c.analisisRevisado = true;
      const v = await verificarTexto(corpus, textoDelAnalisis(a), fuentes.paraVerificar());
      for (const x of v.citas) if (x.estado === "no_encontrada" || x.estado === "articulo_dudoso") fallos.push(`${x.texto}: ${x.detalle}`);
    }
    if (fallos.length) return { contenido: `No se registró. Corrige y vuelve a enviarlo:\n- ${fallos.join("\n- ")}`, error: true };
    alAnalizar?.(a);
    return { contenido: "Análisis registrado." };
  },
});

/** El conjunto depende solo de datos fijos de la conversación, para no invalidar la caché ni el historial. */
export function herramientasPara(tipo: Tipo, conCaso: boolean, web: boolean) {
  const propias = [...NORMAS, ...JURISPRUDENCIA, ...(conCaso ? EXPEDIENTE : []), ...(tipo === "analisis" ? [REGISTRAR] : [])];
  const definiciones: Anthropic.Beta.BetaToolUnion[] = propias.map((h) => {
    const { $schema: _, ...esquema } = z.toJSONSchema(h.esquema) as Record<string, unknown>;
    return { name: h.nombre, description: h.descripcion, input_schema: esquema as Anthropic.Beta.BetaTool.InputSchema, ...(h === REGISTRAR ? { strict: true } : {}) };
  });
  if (web)
    // «direct» evita el filtrado con ejecución de código: conserva las citas y es compatible con retención cero.
    definiciones.push({ type: "web_search_20260318", name: "web_search", max_uses: 6, allowed_domains: DOMINIOS_OFICIALES, allowed_callers: ["direct"], user_location: { type: "approximate", country: "CO", timezone: "America/Bogota" } });
  const mapa = new Map(propias.map((h) => [h.nombre, h]));
  return {
    definiciones,
    paso: (nombre: string, entrada: unknown) => {
      const h = mapa.get(nombre), p = h?.esquema.safeParse(entrada);
      return p?.success ? h!.paso(p.data as never) : "Consultando fuentes";
    },
    async ejecutar(nombre: string, entrada: unknown, c: Contexto): Promise<Resultado> {
      const h = mapa.get(nombre);
      if (!h) return { contenido: `La herramienta ${nombre} no existe.`, error: true };
      const p = h.esquema.safeParse(entrada);
      if (!p.success) return { contenido: `Entrada no válida: ${z.prettifyError(p.error)}`, error: true };
      try {
        return await h.ejecutar(p.data as never, c);
      } catch (e) {
        console.error(`[herramienta ${nombre}]`, e);
        return { contenido: "La fuente no respondió. Inténtalo una vez más; si vuelve a fallar, dile al abogado que no se pudo consultar.", error: true };
      }
    },
  };
}
