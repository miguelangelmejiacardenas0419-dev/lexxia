import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { z } from "zod";
import { Cabecera } from "@/components/cabecera";
import { Enviar, Formulario } from "@/components/formulario";
import { Editor, type Borrador } from "@/components/redaccion";
import { eliminarBorrador } from "@/lib/acciones/agente";
import { agenteDisponible } from "@/lib/agente/turno";
import { conFirma } from "@/lib/db";
import { fecha, nombreDocumento } from "@/lib/estados";
import { exigirSesion } from "@/lib/sesion";

export const metadata: Metadata = { title: "Documento" };
type Fila = Borrador & { titulo: string; tipo: string; caso_id: string | null; caso: string | null; aprobo: string | null; aprobado_en: Date | null; creado_por: string | null };
export default async function Documento({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ version?: string }> }) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const s = await exigirSesion();
  const pedida = Number((await searchParams).version) || null;
  const d = await conFirma(s.ambito, async (sql) => {
    const [b] = await sql<Fila>(
      `select b.id,b.conversacion_id "conversacionId",b.contenido,b.version,b.estado,b.instrucciones,b.verificacion,b.resueltas,coalesce(c.ocupada_hasta>now(),false) ocupada,
        b.titulo,b.tipo,b.caso_id,k.titulo caso,u.name aprobo,b.aprobado_en,b.creado_por
       from borradores b left join conversaciones c on c.id=b.conversacion_id left join casos k on k.id=b.caso_id left join "user" u on u.id=b.aprobado_por where b.id=$1`, [id]);
    if (!b) return null;
    const versiones = await sql<{ version: number; origen: string; autor: string | null; creado_en: Date }>(`select v.version,v.origen,u.name autor,v.creado_en from borrador_versiones v left join "user" u on u.id=v.autor_id where v.borrador_id=$1 order by v.version desc`, [id]);
    const [vieja] = pedida && pedida !== b.version ? await sql<{ contenido: string }>("select contenido from borrador_versiones where borrador_id=$1 and version=$2", [id, pedida]) : [];
    return { b, versiones, vieja };
  });
  if (!d) notFound();
  const { b, versiones, vieja } = d;
  return (
    <>
      <Cabecera titulo={b.titulo} volver={b.caso_id ? { href: `/app/casos/${b.caso_id}?vista=escritos`, texto: b.caso! } : { href: "/app/redaccion", texto: "Redacción" }}>
        {(s.administra || b.creado_por === s.usuario.id) && <Formulario accion={eliminarBorrador.bind(null, id)} className="contents" confirmar="¿Eliminar el documento y todas sus versiones? No se puede deshacer."><Enviar className="boton boton-peligro" ocupado="Eliminando…">Eliminar</Enviar></Formulario>}
      </Cabecera>
      <p className="mb-6 text-[.9375rem] text-tinta-media">{nombreDocumento(b.tipo)}. {b.estado === "aprobado" ? `Aprobado por ${b.aprobo ?? "un usuario retirado"} el ${fecha(b.aprobado_en!, true)}.` : b.version ? `Borrador, versión ${b.version}.` : ""}</p>
      {vieja ? (
        <div className="grid gap-4"><p className="aviso justify-self-start">Estás viendo la versión {pedida}. <a className="enlace" href={`/app/redaccion/${id}`}>Volver a la actual</a></p>
          <pre className="max-w-[78ch] whitespace-pre-wrap border border-linea p-6 font-serif leading-relaxed">{vieja.contenido}</pre></div>
      ) : <Editor b={b} disponible={agenteDisponible()} />}
      {versiones.length > 1 && (
        <details className="no-imprimir mt-10 max-w-3xl"><summary className="font-semibold">Historial de versiones ({versiones.length})</summary>
          <ul className="mt-3 grid gap-1 text-[.9375rem]">{versiones.map((v) => <li key={v.version}><a className="enlace" href={`/app/redaccion/${id}?version=${v.version}`}>Versión {v.version}</a>, {v.origen === "ia" ? `LexIA a pedido de ${v.autor ?? "un usuario retirado"}` : v.autor ?? "un usuario retirado"}, {fecha(v.creado_en, true)}</li>)}</ul></details>)}
    </>
  );
}
