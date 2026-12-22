/**
 * Carga los dos registros oficiales publicados en Datos Abiertos Colombia (CC BY-SA 4.0):
 *   v2k4-2t8s  Sentencias proferidas por la Corte Constitucional
 *   fiev-nid6  Normas del SUIN-Juriscol (Ministerio de Justicia), con vigencia
 * Se puede repetir: reemplaza las normas y actualiza las sentencias sin perder los textos guardados.
 */
import pg from "pg";
import { claveSentencia, anioCompleto } from "../src/lib/corpus/referencias";
import { urlSentencia } from "../src/lib/corpus/urls";
import { exigir } from "./entorno";

const PAGINA = 10_000;

async function descargar(id: string): Promise<Record<string, string>[]> {
  const base = `https://www.datos.gov.co/resource/${id}.json`;
  const [{ total }] = (await (await fetch(`${base}?$select=count(*) as total`)).json()) as { total: string }[];
  const paginas = Array.from({ length: Math.ceil(Number(total) / PAGINA) }, (_, i) => i);
  const filas: Record<string, string>[] = [];
  // De tres en tres: rápido sin abusar de un servicio público.
  for (let i = 0; i < paginas.length; i += 3) {
    const lote = await Promise.all(
      paginas.slice(i, i + 3).map(async (n) => {
        const r = await fetch(`${base}?$order=:id&$limit=${PAGINA}&$offset=${n * PAGINA}`);
        if (!r.ok) throw new Error(`datos.gov.co respondió ${r.status} para ${id}`);
        return (await r.json()) as Record<string, string>[];
      }),
    );
    filas.push(...lote.flat());
  }
  if (filas.length !== Number(total)) throw new Error(`${id}: se esperaban ${total} filas y llegaron ${filas.length}`);
  return filas;
}

const limpio = (v?: string) => (!v || /^(null|s\.d\.)$/i.test(v.trim()) ? null : v.trim());

const db = new pg.Client({ connectionString: exigir("DATABASE_ADMIN_URL") });
await db.connect();
const [crudasSentencias, crudasNormas] = await Promise.all([descargar("v2k4-2t8s"), descargar("fiev-nid6")]);

const sentencias = new Map<string, object>();
let sinFormato = 0;
for (const f of crudasSentencias) {
  const m = /^(SU|T|C)-?\s?(\d+)\s?([A-Z]?)\/(\d{2,4})$/.exec((f.sentencia ?? "").trim());
  if (!m) { sinFormato++; continue; }
  const [, tipo, num, sufijo, a] = m;
  const numero = Number(num), anio = anioCompleto(a);
  const clave = claveSentencia(tipo, numero, sufijo, anio);
  sentencias.set(clave, {
    clave, tipo, numero, sufijo, anio, fecha: f.fecha_sentencia?.slice(0, 10) ?? null, magistrado: limpio(f.magistrado_a), sala: limpio(f.sala),
    proceso: limpio(f.proceso), expediente: limpio([f.expediente_tipo, f.expediente_numero].filter(Boolean).join("-")), url: urlSentencia(tipo, numero, sufijo, anio),
  });
}

const normas: object[] = [];
let normasSinDatos = 0;
for (const f of crudasNormas) {
  const numero = limpio(f.n_mero)?.replace(/^0+(?=\d)/, ""), anio = Number(f.a_o);
  if (!numero || !Number.isInteger(anio) || !limpio(f.tipo)) { normasSinDatos++; continue; }
  normas.push({ tipo: f.tipo.toUpperCase(), numero, anio, entidad: limpio(f.entidad), materia: limpio(f.materia), vigencia: limpio(f.vigencia), articulos: Number(f.art_culos) || null });
}

await db.query("begin");
await db.query(
  `insert into corpus.sentencias (clave,tipo,numero,sufijo,anio,fecha,magistrado,sala,proceso,expediente,url)
   select clave,tipo,numero,sufijo,anio,fecha,magistrado,sala,proceso,expediente,url
   from json_to_recordset($1) as x(clave text,tipo text,numero int,sufijo text,anio int,fecha date,magistrado text,sala text,proceso text,expediente text,url text)
   on conflict (clave) do update set fecha=excluded.fecha, magistrado=excluded.magistrado, sala=excluded.sala, proceso=excluded.proceso, expediente=excluded.expediente, url=excluded.url`,
  [JSON.stringify([...sentencias.values()])],
);
await db.query("truncate corpus.normas");
await db.query(
  `insert into corpus.normas (tipo,numero,anio,entidad,materia,vigencia,articulos)
   select * from json_to_recordset($1) as x(tipo text,numero text,anio int,entidad text,materia text,vigencia text,articulos int)`,
  [JSON.stringify(normas)],
);
for (const [fuente, descripcion, filas] of [
  ["v2k4-2t8s", "Sentencias proferidas por la Corte Constitucional. Corte Constitucional, Datos Abiertos Colombia, CC BY-SA 4.0", sentencias.size],
  ["fiev-nid6", "Normas del Sistema Único de Información Normativa SUIN-Juriscol. Ministerio de Justicia y del Derecho, Datos Abiertos Colombia, CC BY-SA 4.0", normas.length],
] as const) {
  await db.query(
    "insert into corpus.ingestas (fuente,descripcion,filas) values ($1,$2,$3) on conflict (fuente) do update set descripcion=$2, filas=$3, terminado=now()",
    [fuente, descripcion, filas],
  );
}
await db.query("commit");
await db.query("analyze corpus.normas; analyze corpus.sentencias");
await db.end();
console.log(`Sentencias: ${sentencias.size} (descartadas por formato: ${sinFormato}). Normas: ${normas.length} (sin número o año: ${normasSinDatos}).`);
