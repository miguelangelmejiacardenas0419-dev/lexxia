import type { Metadata } from "next";
import Link from "next/link";
import { Cabecera, Fila, Vacio } from "@/components/cabecera";
import { conFirma } from "@/lib/db";
import { fecha } from "@/lib/estados";
import { exigirSesion } from "@/lib/sesion";

export const metadata: Metadata = { title: "Casos" };
type F = { id: string; titulo: string; area: string; cliente: string | null; radicado: string | null; actualizado_en: Date };
export default async function Casos({ searchParams }: { searchParams: Promise<{ q?: string; archivados?: string }> }) {
  const s = await exigirSesion();
  const { q = "", archivados } = await searchParams;
  const estado = archivados ? "archivado" : "activo";
  const casos = await conFirma(s.ambito, (sql) => sql<F>(
    `select id,titulo,area,cliente,radicado,actualizado_en from casos where estado=$1 and ($2='' or unaccent(concat_ws(' ',titulo,cliente,contraparte,radicado)) ilike '%'||unaccent($2)||'%') order by actualizado_en desc limit 200`, [estado, q.trim()]));
  return (
    <>
      <Cabecera titulo={archivados ? "Casos archivados" : "Casos"}><Link className="boton boton-principal" href="/app/casos/nuevo">Caso nuevo</Link></Cabecera>
      <div className="max-w-4xl">
        <form className="mb-4 flex flex-wrap items-center gap-3">
          {archivados && <input type="hidden" name="archivados" value="1" />}
          <input className="entrada max-w-sm" type="search" name="q" defaultValue={q} placeholder="Cliente, contraparte, radicado…" aria-label="Buscar casos" />
          <button className="boton">Buscar</button>
          <Link className="enlace text-[.9375rem]" href={archivados ? "/app/casos" : "/app/casos?archivados=1"}>{archivados ? "Ver activos" : "Ver archivados"}</Link>
        </form>
        {casos.length ? <ul>{casos.map((c) => <Fila key={c.id} href={`/app/casos/${c.id}`} titulo={c.titulo} detalle={[c.area, c.cliente, c.radicado].filter(Boolean).join(", ")} lado={<time className="shrink-0 text-sm text-tinta-media">{fecha(c.actualizado_en)}</time>} />)}</ul>
          : <Vacio accion={!q && !archivados && <Link className="boton boton-principal" href="/app/casos/nuevo">Crear el primer caso</Link>}>{q ? `Ningún caso coincide con «${q}».` : archivados ? "No hay casos archivados." : "Un caso reúne los hechos, los documentos, el análisis y los escritos. LexIA trabaja con todo ese contexto."}</Vacio>}
      </div>
    </>
  );
}
