import "server-only";
import { corpus, type Sql } from "../db";
import { descargarProvidencia } from "./corte";
import { claveSentencia } from "./referencias";
import { urlSentencia } from "./urls";

export type Sentencia = { clave: string; tipo: string; numero: number; anio: number; fecha: string | null; magistrado: string | null; sala: string | null; proceso: string | null; url: string; leida: boolean };
const COLUMNAS = "clave,tipo,numero,anio,fecha::text,magistrado,sala,proceso,url,texto_en is not null as leida";

/** Palabras de la consulta unidas con «o», para cuando exigirlas todas no devuelve nada. */
export const CONSULTA_AMPLIA = `replace(plainto_tsquery('corpus.es', $1)::text, '&', '|')::tsquery`;

/** Garantiza que el texto de la sentencia esté guardado; lo descarga de la relatoría la primera vez. */
export async function asegurarSentencia(tipo: string, numero: number, sufijo: string, anio: number): Promise<Sentencia | null> {
  const clave = claveSentencia(tipo, numero, sufijo, anio);
  const buscar = async () => (await corpus<Sentencia>(`select ${COLUMNAS} from corpus.sentencias where clave=$1`, [clave]))[0];
  const s = await buscar();
  if (s?.leida) return s;
  const url = s?.url ?? urlSentencia(tipo, numero, sufijo, anio);
  const parrafos = await descargarProvidencia(url);
  if (!parrafos) return s ?? null;
  // La página debe corresponder a la sentencia pedida, no a otra.
  const cabecera = parrafos.slice(0, 80).join(" ").replace(/\s/g, "");
  if (!cabecera.includes(`${numero}${sufijo}`)) return s ?? null;
  if (!s)
    await corpus("insert into corpus.sentencias (clave,tipo,numero,sufijo,anio,url) values ($1,$2,$3,$4,$5,$6) on conflict do nothing", [clave, tipo, numero, sufijo, anio, url]);
  await corpus(
    `with p as (insert into corpus.sentencia_parrafos (clave,orden,texto) select $1, o, t from unnest($2::text[]) with ordinality x(t,o) on conflict do nothing)
     update corpus.sentencias set texto_en=now() where clave=$1`,
    [clave, parrafos],
  );
  return (await buscar()) ?? null;
}

/** Los párrafos más pertinentes, cada uno con su continuación, y la decisión final. */
export async function parrafosPertinentes(clave: string, consulta: string, max = 12) {
  return corpus<{ orden: number; texto: string }>(
    `with q as (select ${CONSULTA_AMPLIA} as q),
      mejores as (select p.orden from corpus.sentencia_parrafos p, q where p.clave=$2 and p.tsv @@ q.q and length(p.texto) > 60
                  order by ts_rank_cd(p.tsv, q.q, 1) desc limit $3),
      decision as (select max(orden) as o from corpus.sentencia_parrafos where clave=$2 and texto ~* '^(IV|V|VI|VII|VIII|IX|X|[0-9]+)?[. ]*(RESUELVE|R E S U E L V E|DECISI[OÓ]N)[:. ]*$')
     select distinct p.orden, p.texto from corpus.sentencia_parrafos p, decision d
     where p.clave=$2 and (p.orden in (select orden from mejores) or p.orden in (select orden+1 from mejores) or p.orden between d.o and d.o + 14)
     order by p.orden`,
    [consulta, clave, max],
  );
}

export async function buscarSentencias(f: { q?: string; tipo?: string; anio?: number }, limite = 40) {
  const m = /(SU|T|C)?[-\s]*(\d{1,4})([A-Z])?(?:\s*(?:\/|-|de)\s*(\d{2,4}))?/i.exec(f.q ?? "");
  const porNumero = m && /\d/.test(f.q ?? "");
  return corpus<Sentencia>(
    `select ${COLUMNAS} from corpus.sentencias
     where ($1::text is null or tipo=$1) and ($2::int is null or anio=$2) and ($3::int is null or numero=$3)
       and ($4::text is null or unaccent(coalesce(magistrado,'')) ilike '%'||unaccent($4)||'%')
     order by fecha desc nulls last, numero desc limit $5`,
    [
      (porNumero && m[1]?.toUpperCase()) || f.tipo || null,
      (porNumero && m[4] && (m[4].length === 4 ? Number(m[4]) : Number(m[4]) > 90 ? 1900 + Number(m[4]) : 2000 + Number(m[4]))) || f.anio || null,
      porNumero ? Number(m[2]) : null, f.q && !porNumero ? f.q : null, limite,
    ],
  );
}

export type Norma = { id: number; tipo: string; numero: string; anio: number; entidad: string | null; materia: string | null; vigencia: string | null; articulos: number | null };
export async function buscarNormas(f: { q?: string; tipo?: string; anio?: number }, limite = 40, sql: Sql = corpus) {
  const m = /(\d{1,6})(?:\s*(?:\/|-|de)\s*(\d{4}))?/.exec((f.q ?? "").replace(/(\d)\.(\d{3})/, "$1$2"));
  return sql<Norma>(
    `select * from corpus.normas where ($1::text is null or tipo=$1) and ($2::int is null or anio=$2) and ($3::text is null or numero=$3)
       and ($4::text is null or unaccent(coalesce(materia,'')) ilike '%'||unaccent($4)||'%')
     order by (tipo in ('LEY','CONSTITUCION POLITICA','CODIGO')) desc, anio desc, numero limit $5`,
    [f.tipo || null, (m?.[2] && Number(m[2])) || f.anio || null, m ? m[1].replace(/^0+(?=\d)/, "") : null, f.q && !m ? f.q : null, limite],
  );
}

export type Articulo = { slug: string; corto: string; nombre: string; numero: string; epigrafe: string; bloques: string[]; estado: string; url: string; nota_version: string };
export async function leerArticulo(slug: string, numero: string) {
  return (await corpus<Articulo>("select a.slug,c.corto,c.nombre,a.numero,a.epigrafe,a.bloques,a.estado,a.url,c.nota_version from corpus.articulos a join corpus.codigos c using (slug) where a.slug=$1 and a.numero=$2", [slug, numero]))[0];
}
export const slugDe = async (tipo: string, numero: string, anio: number) =>
  (await corpus<{ slug: string }>("select slug from corpus.codigos where tipo=$1 and numero=$2 and anio=$3", [tipo, numero, anio]))[0]?.slug;

export const estadoCorpus = () => corpus<{ fuente: string; descripcion: string; filas: number; terminado: Date }>("select * from corpus.ingestas order by fuente");
