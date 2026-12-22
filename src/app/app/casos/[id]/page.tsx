import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { VistaAnalisis, type FuenteConTexto } from "@/components/analisis";
import { Cabecera, Fila, Vacio } from "@/components/cabecera";
import { BotonAnalisis, SubirDocumentos } from "@/components/caso";
import { FormCaso, type Caso } from "@/components/form-caso";
import { Enviar, Formulario } from "@/components/formulario";
import { archivarCaso, eliminarCaso, eliminarDocumento } from "@/lib/acciones/casos";
import type { Analisis } from "@/lib/agente/analisis";
import { agenteDisponible } from "@/lib/agente/turno";
import type { Verificacion } from "@/lib/corpus/verificador";
import { conFirma } from "@/lib/db";
import { fecha, nombreDocumento } from "@/lib/estados";
import { exigirSesion } from "@/lib/sesion";

export const metadata: Metadata = { title: "Caso" };
const VISTAS = { ficha: "Ficha", documentos: "Documentos", analisis: "Análisis", consultas: "Consultas", escritos: "Escritos" } as const;
type Vista = keyof typeof VISTAS;

export default async function PaginaCaso({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ vista?: string }> }) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const pedida = (await searchParams).vista;
  const vista: Vista = pedida && pedida in VISTAS ? (pedida as Vista) : "ficha";
  const s = await exigirSesion();
  const d = await conFirma(s.ambito, async (sql) => {
    const [caso] = await sql<Caso>("select id,titulo,area,radicado,cliente,contraparte,despacho,hechos,estado from casos where id=$1", [id]);
    if (!caso) return null;
    const [n] = await sql<Record<string, number>>(
      `select (select count(*) from documentos where caso_id=$1) documentos, (select count(*) from analisis where caso_id=$1) analisis,
        (select count(*) from conversaciones where caso_id=$1 and tipo='consulta') consultas, (select count(*) from borradores where caso_id=$1) escritos`, [id]);
    const docs = vista === "documentos" ? await sql<{ id: string; nombre: string; estado: string; paginas: number | null; bytes: number; creado_en: Date }>("select id,nombre,estado,paginas,bytes,creado_en from documentos where caso_id=$1 order by creado_en desc", [id]) : [];
    const [analisis] = vista === "analisis" ? await sql<{ resultado: Analisis; verificacion: Verificacion; creado_en: Date; conversacion_id: string }>("select resultado,verificacion,creado_en,conversacion_id from analisis where caso_id=$1 order by creado_en desc limit 1", [id]) : [];
    const fuentes = analisis ? await sql<FuenteConTexto>("select etiqueta,titulo,url,bloques from fuentes where conversacion_id=$1 order by id", [analisis.conversacion_id]) : [];
    const [enCurso] = vista === "analisis" ? await sql("select 1 from conversaciones where caso_id=$1 and tipo='analisis' and ocupada_hasta > now()", [id]) : [];
    const consultas = vista === "consultas" ? await sql<{ id: string; titulo: string; actualizado_en: Date; autor: string }>(`select c.id,c.titulo,c.actualizado_en,u.name autor from conversaciones c join "user" u on u.id=c.creado_por where c.caso_id=$1 and c.tipo='consulta' order by c.actualizado_en desc`, [id]) : [];
    const escritos = vista === "escritos" ? await sql<{ id: string; titulo: string; tipo: string; estado: string; actualizado_en: Date }>("select id,titulo,tipo,estado,actualizado_en from borradores where caso_id=$1 order by actualizado_en desc", [id]) : [];
    return { caso, n, docs, analisis, fuentes, enCurso, consultas, escritos };
  });
  if (!d) notFound();
  const { caso } = d;
  const hora = (f: Date) => <time className="shrink-0 text-sm text-tinta-media">{fecha(f)}</time>;
  return (
    <>
      <Cabecera titulo={caso.titulo} volver={{ href: "/app/casos", texto: "Casos" }}>
        <Link className="boton" href={`/app/asistente?caso=${id}`}>Consultar</Link>
        <Link className="boton boton-principal" href={`/app/redaccion/nuevo?caso=${id}`}>Redactar</Link>
      </Cabecera>
      {caso.estado === "archivado" && <p className="aviso mb-6">Este caso está archivado.</p>}
      <nav aria-label="Secciones del caso" className="mb-8 flex gap-5 overflow-x-auto border-b border-linea">
        {(Object.keys(VISTAS) as Vista[]).map((v) => (
          <Link key={v} href={`/app/casos/${id}?vista=${v}`} aria-current={v === vista ? "page" : undefined} className={`-mb-px shrink-0 border-b-3 pb-2 ${v === vista ? "border-tinta font-bold" : "border-transparent text-tinta-media hover:text-tinta"}`}>
            {VISTAS[v]}{v !== "ficha" && d.n[v] > 0 && ` (${d.n[v]})`}</Link>))}
      </nav>

      {vista === "ficha" && (
        <div className="grid gap-12">
          <FormCaso caso={caso} />
          <section className="flex flex-wrap items-start gap-3 border-t border-mesa-honda pt-6">
            <form action={archivarCaso.bind(null, id, caso.estado === "activo")}><Enviar className="boton">{caso.estado === "activo" ? "Archivar caso" : "Reactivar caso"}</Enviar></form>
            {s.administra && <Formulario accion={eliminarCaso.bind(null, id)} className="contents" confirmar="¿Eliminar el caso con sus documentos, consultas y escritos? No se puede deshacer."><Enviar className="boton boton-peligro" ocupado="Eliminando…">Eliminar caso</Enviar></Formulario>}
          </section>
        </div>
      )}
      {vista === "documentos" && (
        <div className="grid max-w-4xl gap-6"><SubirDocumentos casoId={id} />
          {d.docs.length ? <ul>{d.docs.map((x) => (
            <li key={x.id} className="flex flex-wrap items-center justify-between gap-3 border-b border-mesa-honda py-3">
              <div className="min-w-0"><a className="enlace font-semibold wrap-anywhere" href={`/api/documentos/${x.id}`}>{x.nombre}</a>
                <p className="text-sm text-tinta-media">{x.paginas ? `${x.paginas} ${x.paginas === 1 ? "página" : "páginas"}, ` : ""}{x.bytes < 1048576 ? `${Math.max(1, Math.round(x.bytes / 1024))} KB` : `${(x.bytes / 1048576).toFixed(1)} MB`}, {fecha(x.creado_en)}</p></div>
              <div className="flex items-center gap-4">{x.estado !== "listo" && <span className="sello" data-tono="amarillo">Escaneado sin texto</span>}
                <Formulario accion={eliminarDocumento.bind(null, x.id)} className="contents" confirmar={`¿Eliminar «${x.nombre}»? No se puede deshacer.`}><Enviar className="enlace text-sm" ocupado="Eliminando…">Eliminar</Enviar></Formulario></div>
            </li>))}</ul> : <Vacio>Sube la demanda, los contratos, las respuestas o las pruebas. LexIA los leerá para el análisis y los citará por su nombre.</Vacio>}
        </div>
      )}
      {vista === "analisis" && (
        <div className="grid gap-8">
          {d.enCurso ? <p className="aviso justify-self-start">Hay un análisis en curso. Recarga en unos minutos para verlo.</p> : (
            <>{!d.analisis && <p className="max-w-[62ch]">LexIA leerá la ficha y los documentos, investigará normas y jurisprudencia, y entregará argumentos de ambas partes, riesgos, términos y vacíos. Todo argumento debe tener fuente o se rechaza.</p>}
              <BotonAnalisis casoId={id} disponible={agenteDisponible()} repetir={Boolean(d.analisis)} /></>)}
          {d.analisis && <><p className="text-sm text-tinta-media">Hecho el {fecha(d.analisis.creado_en, true)} con los datos que tenía el caso en ese momento.</p><VistaAnalisis a={d.analisis.resultado} v={d.analisis.verificacion} fuentes={d.fuentes} /></>}
        </div>
      )}
      {vista === "consultas" && <div className="max-w-4xl">{d.consultas.length ? <ul>{d.consultas.map((c) => <Fila key={c.id} href={`/app/asistente/${c.id}`} titulo={c.titulo} detalle={c.autor} lado={hora(c.actualizado_en)} />)}</ul> : <Vacio accion={<Link className="boton boton-principal" href={`/app/asistente?caso=${id}`}>Hacer una consulta</Link>}>Las consultas de este caso las ve toda la firma. LexIA tendrá a mano la ficha y los documentos.</Vacio>}</div>}
      {vista === "escritos" && <div className="max-w-4xl">{d.escritos.length ? <ul>{d.escritos.map((b) => <Fila key={b.id} href={`/app/redaccion/${b.id}`} titulo={b.titulo} detalle={`${nombreDocumento(b.tipo)}, ${b.estado === "aprobado" ? "aprobado" : "en borrador"}`} lado={hora(b.actualizado_en)} />)}</ul> : <Vacio accion={<Link className="boton boton-principal" href={`/app/redaccion/nuevo?caso=${id}`}>Redactar un escrito</Link>}>Aquí quedarán las tutelas, demandas, contratos y demás escritos del caso.</Vacio>}</div>}
    </>
  );
}
