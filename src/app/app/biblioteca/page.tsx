import type { Metadata } from "next";
import { Cabecera, Vacio } from "@/components/cabecera";
import { buscarNormas, buscarSentencias, estadoCorpus } from "@/lib/corpus/consultas";
import { urlRegistroNorma } from "@/lib/corpus/urls";
import { fecha, nombreNorma } from "@/lib/estados";
import { exigirSesion } from "@/lib/sesion";

export const metadata: Metadata = { title: "Biblioteca" };
const SIN_VIGOR = /derogad|no vigente|inexequible|nulo|suspendid|sustituid/i;
export default async function Biblioteca({ searchParams }: { searchParams: Promise<{ q?: string; en?: string }> }) {
  await exigirSesion();
  const { q = "", en } = await searchParams;
  const jur = en === "sentencias";
  const [normas, sentencias, corpus] = await Promise.all([!jur ? buscarNormas({ q: q.trim().slice(0, 120) }) : [], jur ? buscarSentencias({ q: q.trim().slice(0, 120) }) : [], estadoCorpus()]);
  const externo = (href: string, t: string) => <a className="enlace font-semibold" href={href} target="_blank" rel="noopener noreferrer">{t}</a>;
  return (
    <>
      <Cabecera titulo="Biblioteca" />
      <form className="mb-6 flex flex-wrap gap-3">
        <label className="sr-only" htmlFor="en">Buscar en</label>
        <select id="en" name="en" className="entrada w-auto" defaultValue={jur ? "sentencias" : "normas"}><option value="normas">Normas</option><option value="sentencias">Corte Constitucional</option></select>
        <input className="entrada max-w-md" type="search" name="q" defaultValue={q} aria-label="Buscar" placeholder="Ley 1564 de 2012, T-760/08, materia o magistrado" />
        <button className="boton boton-principal">Buscar</button>
      </form>
      {normas.length > 0 && <div className="overflow-x-auto"><table className="w-full max-w-5xl min-w-2xl text-left text-[.9375rem]">
        <thead><tr className="border-b-2 border-tinta"><th className="py-2 pr-4">Norma</th><th className="py-2 pr-4">Vigencia</th><th className="py-2 pr-4">Materia</th><th className="py-2">Entidad</th></tr></thead>
        <tbody>{normas.map((n) => <tr key={n.id} className="border-b border-mesa-honda align-top"><td className="py-2 pr-4 whitespace-nowrap">{externo(urlRegistroNorma(n.tipo, n.numero, n.anio), nombreNorma(n.tipo, n.numero, n.anio))}</td>
          <td className="py-2 pr-4"><span className="sello" data-tono={!n.vigencia ? "amarillo" : SIN_VIGOR.test(n.vigencia) ? "rosa" : "verde"}>{n.vigencia ?? "Sin dato"}</span></td><td className="py-2 pr-4">{n.materia?.replaceAll("|", ", ")}</td><td className="py-2">{n.entidad}</td></tr>)}</tbody></table></div>}
      {sentencias.length > 0 && <div className="overflow-x-auto"><table className="w-full max-w-5xl min-w-xl text-left text-[.9375rem]">
        <thead><tr className="border-b-2 border-tinta"><th className="py-2 pr-4">Sentencia</th><th className="py-2 pr-4">Fecha</th><th className="py-2 pr-4">Ponente</th><th className="py-2">Proceso</th></tr></thead>
        <tbody>{sentencias.map((n) => <tr key={n.clave} className="border-b border-mesa-honda align-top"><td className="py-2 pr-4 whitespace-nowrap">{externo(n.url, n.clave)}</td><td className="py-2 pr-4 whitespace-nowrap">{n.fecha ? fecha(`${n.fecha}T12:00:00Z`) : ""}</td><td className="py-2 pr-4">{n.magistrado}</td><td className="py-2">{n.proceso}</td></tr>)}</tbody></table></div>}
      {!normas.length && !sentencias.length && <Vacio>Sin resultados para «{q}». Prueba con el número y el año, o con una sola palabra de la materia.</Vacio>}
      <footer className="mt-10 max-w-[80ch] border-t border-mesa-honda pt-4 text-sm text-tinta-media">
        {corpus.map((c) => <p key={c.fuente}>{c.descripcion}: {c.filas.toLocaleString("es-CO")} registros, cargados el {fecha(c.terminado)}.</p>)}
        <p className="mt-2">Datos de SUIN-Juriscol (Ministerio de Justicia) y de la Corte Constitucional, publicados en <a className="enlace" href="https://www.datos.gov.co" target="_blank" rel="noopener noreferrer">Datos Abiertos Colombia</a> con licencia <a className="enlace" href="https://creativecommons.org/licenses/by-sa/4.0/deed.es" target="_blank" rel="noopener noreferrer">CC BY-SA 4.0</a>. LexIA los normaliza para poder buscarlos.</p>
      </footer>
    </>
  );
}
