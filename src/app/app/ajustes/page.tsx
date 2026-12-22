import type { Metadata } from "next";
import { Salir } from "@/components/acceso";
import { Cabecera } from "@/components/cabecera";
import { Enviar, Formulario } from "@/components/formulario";
import { guardarAjustes } from "@/lib/acciones/firma";
import { conFirma } from "@/lib/db";
import { fecha } from "@/lib/estados";
import { estadoPlan } from "@/lib/firma";
import { pesos, PLANES, type Plan } from "@/lib/planes";
import { exigirSesion } from "@/lib/sesion";

export const metadata: Metadata = { title: "Ajustes" };
const ACCION: Record<string, string> = {
  "firma.crear": "creó la firma", "equipo.invitar": "invitó a un colega", "equipo.cancelar_invitacion": "canceló una invitación", "equipo.retirar": "retiró a un usuario", "ajustes.busqueda_web": "cambió la búsqueda web",
  "caso.crear": "creó un caso", "caso.editar": "editó un caso", "caso.archivar": "archivó un caso", "caso.reactivar": "reactivó un caso", "caso.eliminar": "eliminó un caso", "documento.subir": "subió un documento", "documento.eliminar": "eliminó un documento",
  "agente.consulta": "hizo una consulta", "agente.analisis": "pidió un análisis", "agente.redaccion": "pidió una redacción", "conversacion.eliminar": "eliminó una consulta",
  "borrador.editar": "editó un escrito", "borrador.aprobar": "aprobó un escrito", "borrador.descargar": "descargó un escrito", "borrador.eliminar": "eliminó un escrito", "cita.comprobada_por_abogado": "dio por comprobada una cita", "cita.reabrir": "reabrió una cita",
};
export default async function Ajustes() {
  const s = await exigirSesion();
  const d = await conFirma(s.ambito, async (sql) => ({
    plan: await estadoPlan(sql),
    auditoria: s.administra ? await sql<{ id: number; accion: string; detalle: Record<string, unknown>; creado_en: Date; quien: string | null }>(`select a.id,a.accion,a.detalle,a.creado_en,u.name quien from auditoria a left join "user" u on u.id=a.usuario_id order by a.id desc limit 60`) : [],
  }));
  const p = d.plan;
  const ventas = process.env.LEXIA_CORREO_VENTAS;
  return (
    <>
      <Cabecera titulo="Ajustes" />
      <div className="grid max-w-4xl gap-12">
        <section className="grid gap-3"><h2 className="text-lg">Plan {PLANES[p.plan].nombre}</h2>
          <p>{p.usadas} de {p.limite} consultas usadas este mes.{p.plan === "prueba" && ` La prueba ${p.vencido ? "terminó" : "termina"} el ${fecha(p.pruebaHasta)}.`}</p>
          <meter className="h-3 w-full max-w-md" min={0} max={p.limite} high={p.limite * 0.8} value={Math.min(p.usadas, p.limite)}>{p.usadas} de {p.limite}</meter>
          <ul className="mt-2 grid gap-2">{(Object.keys(PLANES) as Plan[]).filter((k) => k !== "prueba" && k !== p.plan).map((k) => <li key={k}><b>{PLANES[k].nombre}</b>, {pesos(PLANES[k].precioCop!)} al mes: {PLANES[k].consultasMes} consultas y {PLANES[k].usuarios} {PLANES[k].usuarios === 1 ? "usuario" : "usuarios"}.</li>)}</ul>
          <p className="text-[.9375rem]">{ventas ? <>Para cambiar de plan, escribe a <a className="enlace" href={`mailto:${ventas}`}>{ventas}</a>.</> : "Para cambiar de plan, escribe a quien te dio acceso a LexIA."}</p></section>
        {s.administra && <section className="grid gap-3"><h2 className="text-lg">Búsqueda web</h2>
          <Formulario accion={guardarAjustes} className="grid justify-items-start gap-4"><label className="flex items-start gap-3"><input type="checkbox" name="busqueda_web" defaultChecked={p.busquedaWeb} className="mt-1 size-4 accent-tapete" />
            <span className="max-w-[62ch]">Permitir que LexIA busque en sitios oficiales (Rama Judicial, Corte Suprema, Consejo de Estado, ministerios y superintendencias). Tiene instrucciones de no incluir datos del caso en las búsquedas. Sin ella, solo usa los registros y la relatoría de la Corte Constitucional.</span></label><Enviar className="boton">Guardar</Enviar></Formulario></section>}
        {s.administra && <section className="grid gap-3"><h2 className="text-lg">Actividad reciente</h2>
          <ul className="grid gap-1.5 text-[.9375rem]">{d.auditoria.map((a) => <li key={a.id}><time className="text-tinta-media">{fecha(a.creado_en, true)}</time> <b>{a.quien ?? "Usuario retirado"}</b> {ACCION[a.accion] ?? a.accion}{typeof (a.detalle.titulo ?? a.detalle.nombre ?? a.detalle.clave ?? a.detalle.correo) === "string" && `: ${a.detalle.titulo ?? a.detalle.nombre ?? a.detalle.clave ?? a.detalle.correo}`}</li>)}</ul></section>}
        <section className="grid justify-items-start gap-2"><h2 className="text-lg">Tu cuenta</h2><p>{s.usuario.nombre}, {s.usuario.correo}</p><Salir className="boton" /></section>
      </div>
    </>
  );
}
