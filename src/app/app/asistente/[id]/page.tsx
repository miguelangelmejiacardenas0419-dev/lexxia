import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { Cabecera } from "@/components/cabecera";
import { Chat } from "@/components/chat";
import { Enviar, Formulario } from "@/components/formulario";
import { eliminarConversacion } from "@/lib/acciones/agente";
import type { Cita, FuenteVisible } from "@/lib/agente/eventos";
import { agenteDisponible } from "@/lib/agente/turno";
import type { Verificacion } from "@/lib/corpus/verificador";
import { conFirma } from "@/lib/db";
import { exigirSesion } from "@/lib/sesion";

export const metadata: Metadata = { title: "Consulta" };
export default async function Conversacion({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const s = await exigirSesion();
  const d = await conFirma(s.ambito, async (sql) => {
    const [c] = await sql<{ titulo: string; tipo: string; caso_id: string | null; caso: string | null; ocupada: boolean; creado_por: string }>(
      "select c.titulo,c.tipo,c.caso_id,k.titulo caso,coalesce(c.ocupada_hasta > now(),false) ocupada,c.creado_por from conversaciones c left join casos k on k.id=c.caso_id where c.id=$1", [id]);
    if (!c) return null;
    const turnos = await sql<{ pregunta: string; segmentos: { texto: string; citas: Cita[] }; verificacion: Verificacion; estado: string }>("select pregunta,segmentos,verificacion,estado from turnos where conversacion_id=$1 order by orden", [id]);
    const fuentes = await sql<FuenteVisible>("select etiqueta,tipo,titulo,url from fuentes where conversacion_id=$1 order by id", [id]);
    return { c, turnos, fuentes };
  });
  if (!d || d.c.tipo !== "consulta") notFound();
  return (
    <>
      <Cabecera titulo={d.c.titulo} volver={d.c.caso_id ? { href: `/app/casos/${d.c.caso_id}?vista=consultas`, texto: d.c.caso! } : { href: "/app/asistente", texto: "Todas las consultas" }}>
        <Link className="boton" href={d.c.caso_id ? `/app/asistente?caso=${d.c.caso_id}` : "/app/asistente"}>Consulta nueva</Link>
        {(s.administra || d.c.creado_por === s.usuario.id) && <Formulario accion={eliminarConversacion.bind(null, id)} className="contents" confirmar="¿Eliminar esta consulta y sus fuentes? No se puede deshacer."><Enviar className="boton boton-peligro" ocupado="Eliminando…">Eliminar</Enviar></Formulario>}
      </Cabecera>
      <Chat id={id} casoId={d.c.caso_id} ocupada={d.c.ocupada} disponible={agenteDisponible()} fuentes={d.fuentes}
        turnos={d.turnos.map((t) => ({ pregunta: t.pregunta, respuesta: { ...t.segmentos, verificacion: t.verificacion, incompleta: t.estado === "incompleto" } }))} />
    </>
  );
}
