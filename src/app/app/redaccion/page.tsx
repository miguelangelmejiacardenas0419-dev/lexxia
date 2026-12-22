import type { Metadata } from "next";
import Link from "next/link";
import { Cabecera, Fila, Vacio } from "@/components/cabecera";
import { conFirma } from "@/lib/db";
import { fecha, nombreDocumento } from "@/lib/estados";
import { exigirSesion } from "@/lib/sesion";

export const metadata: Metadata = { title: "Redacción" };
export default async function Redaccion() {
  const s = await exigirSesion();
  const filas = await conFirma(s.ambito, (sql) => sql<{ id: string; titulo: string; tipo: string; estado: string; caso: string | null; actualizado_en: Date }>(
    "select b.id,b.titulo,b.tipo,b.estado,k.titulo caso,b.actualizado_en from borradores b left join casos k on k.id=b.caso_id order by b.actualizado_en desc limit 200"));
  return (
    <>
      <Cabecera titulo="Redacción"><Link className="boton boton-principal" href="/app/redaccion/nuevo">Documento nuevo</Link></Cabecera>
      <div className="max-w-4xl">
        {filas.length ? <ul>{filas.map((b) => <Fila key={b.id} href={`/app/redaccion/${b.id}`} titulo={b.titulo} detalle={[nombreDocumento(b.tipo), b.caso].filter(Boolean).join(", ")}
          lado={<span className="flex shrink-0 items-center gap-3 text-sm text-tinta-media">{b.estado === "aprobado" && <span className="sello text-tinta" data-tono="verde">Aprobado</span>}<time>{fecha(b.actualizado_en)}</time></span>} />)}</ul>
          : <Vacio accion={<Link className="boton boton-principal" href="/app/redaccion/nuevo">Redactar el primero</Link>}>Tutelas, demandas, contratos, recursos y conceptos. LexIA investiga, escribe el borrador y comprueba cada cita; tú lo revisas y lo apruebas.</Vacio>}
      </div>
    </>
  );
}
