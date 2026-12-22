import type { Metadata } from "next";
import { Cabecera } from "@/components/cabecera";
import { FormRedaccion } from "@/components/redaccion";
import { agenteDisponible } from "@/lib/agente/turno";
import { conFirma } from "@/lib/db";
import { exigirSesion } from "@/lib/sesion";

export const metadata: Metadata = { title: "Documento nuevo" };
export default async function Nuevo({ searchParams }: { searchParams: Promise<{ caso?: string }> }) {
  const s = await exigirSesion();
  const { caso } = await searchParams;
  const casos = await conFirma(s.ambito, (sql) => sql<{ id: string; titulo: string }>("select id,titulo from casos where estado='activo' order by actualizado_en desc limit 500"));
  return (<><Cabecera titulo="Documento nuevo" volver={{ href: "/app/redaccion", texto: "Redacción" }} /><FormRedaccion casos={casos} casoId={casos.find((c) => c.id === caso)?.id} disponible={agenteDisponible()} /></>);
}
