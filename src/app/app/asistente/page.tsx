import type { Metadata } from "next";
import { Cabecera, Fila } from "@/components/cabecera";
import { Chat } from "@/components/chat";
import { agenteDisponible } from "@/lib/agente/turno";
import { conFirma } from "@/lib/db";
import { fecha } from "@/lib/estados";
import { exigirSesion } from "@/lib/sesion";
import { z } from "zod";

export const metadata: Metadata = { title: "Asistente" };
export default async function Asistente({ searchParams }: { searchParams: Promise<{ q?: string; caso?: string }> }) {
  const s = await exigirSesion();
  const { q, caso } = await searchParams;
  const [recientes, [c]] = await conFirma(s.ambito, async (sql) => [
    await sql<{ id: string; titulo: string; caso: string | null; actualizado_en: Date }>(
      "select c.id,c.titulo,k.titulo caso,c.actualizado_en from conversaciones c left join casos k on k.id=c.caso_id where c.tipo='consulta' and exists(select 1 from turnos t where t.conversacion_id=c.id) order by c.actualizado_en desc limit 15"),
    z.uuid().safeParse(caso).success ? await sql<{ id: string; titulo: string }>("select id,titulo from casos where id=$1", [caso]) : [],
  ]);
  return (
    <>
      <Cabecera titulo={c ? `Consulta sobre ${c.titulo}` : "Consulta nueva"} volver={c && { href: `/app/casos/${c.id}`, texto: "Volver al caso" }} />
      <Chat key={c?.id ?? "nueva"} casoId={c?.id ?? null} disponible={agenteDisponible()} borrador={q?.slice(0, 12000)} />
      {!c && recientes.length > 0 && (
        <section className="mt-10 max-w-3xl"><h2 className="mb-2 text-lg">Consultas anteriores</h2>
          <ul>{recientes.map((r) => <Fila key={r.id} href={`/app/asistente/${r.id}`} titulo={r.titulo} detalle={r.caso ? `En ${r.caso}` : "Solo la ves tú"} lado={<time className="shrink-0 text-sm text-tinta-media">{fecha(r.actualizado_en)}</time>} />)}</ul>
        </section>
      )}
    </>
  );
}
