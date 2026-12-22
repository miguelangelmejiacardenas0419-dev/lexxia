/**
 * Añade a la biblioteca el articulado de una norma a partir de un archivo que tengas derecho a usar.
 * No descarga nada: las compilaciones en línea suelen prohibir la copia comercial (ver docs/ARQUITECTURA.md).
 *
 * npm run importar:norma -- --archivo cgp.pdf --tipo LEY --numero 1564 --anio 2012 \
 *   --nombre "Código General del Proceso" --corto CGP --url https://… --version "Diario Oficial 48.489 de 2012"
 */
import { readFile } from "node:fs/promises";
import path from "node:path";
import { parseArgs } from "node:util";
import mammoth from "mammoth";
import pg from "pg";
import { extractText, getDocumentProxy } from "unpdf";
import { partirArticulos } from "../src/lib/corpus/articulado";
import { slugDeNorma } from "../src/lib/corpus/verificador";
import { exigir } from "./entorno";

const texto_ = { type: "string" } as const;
const { values: v } = parseArgs({ options: { archivo: texto_, tipo: texto_, numero: texto_, anio: texto_, nombre: texto_, corto: texto_, url: texto_, version: texto_, area: texto_ } });
for (const k of ["archivo", "tipo", "numero", "anio", "nombre", "url", "version"] as const) if (!v[k]) throw new Error(`Falta --${k}`);
const b = await readFile(v.archivo!);
const ext = path.extname(v.archivo!).toLowerCase();
const texto =
  ext === ".pdf" ? (await extractText(await getDocumentProxy(new Uint8Array(b)), { mergePages: false })).text.join("\n")
  : ext === ".docx" ? (await mammoth.extractRawText({ buffer: b })).value
  : b.toString("utf8");
const articulos = partirArticulos(texto);
if (!articulos.length) throw new Error("No se reconoció ningún artículo. El archivo debe tener texto (no imagen) y encabezados «Artículo N».");

const tipo = v.tipo!.toUpperCase(), anio = Number(v.anio);
const slug = v.numero!.toUpperCase() === "CP" ? "constitucion_politica_1991" : slugDeNorma(tipo, v.numero!, anio);
const db = new pg.Client({ connectionString: exigir("DATABASE_ADMIN_URL") });
await db.connect();
try {
  await db.query("begin");
  await db.query("delete from corpus.codigos where slug=$1", [slug]);
  await db.query("insert into corpus.codigos (slug,tipo,numero,anio,nombre,corto,area,url,nota_version) values ($1,$2,$3,$4,$5,$6,$7,$8,$9)", [slug, tipo, v.numero, anio, v.nombre, v.corto ?? v.nombre, v.area ?? "General", v.url, `Texto según ${v.version}. Comprueba si hubo reformas posteriores.`]);
  for (const [i, a] of articulos.entries())
    await db.query("insert into corpus.articulos (slug,numero,orden,epigrafe,bloques,estado,url,tsv) values ($1,$2,$3,$4,$5,$6,$7,to_tsvector('corpus.es',$8))", [slug, a.numero, i, a.epigrafe, a.bloques, a.estado, v.url, `${a.epigrafe} ${a.bloques.join(" ")}`]);
  await db.query("commit");
} catch (e) {
  await db.query("rollback");
  throw e;
} finally {
  await db.end();
}
console.log(`${v.nombre}: ${articulos.length} artículos (del ${articulos[0].numero} al ${articulos.at(-1)!.numero}). Revisa que el conteo coincida con la norma.`);
