import type { Metadata } from "next";
import Link from "next/link";
import { Fila, Vacio } from "@/components/cabecera";
import { resumenVerificacion } from "@/components/verificacion";
import type { Verificacion } from "@/lib/corpus/verificador";
import { conFirma } from "@/lib/db";
import { fecha, nombreDocumento } from "@/lib/estados";
import { estadoPlan } from "@/lib/firma";
import { exigirSesion } from "@/lib/sesion";

export const metadata: Metadata = { title: "Inicio" };
export default async function Inicio() {
  const s = await exigirSesion();
  const d = await conFirma(s.ambito, async (sql) => ({
    plan: await estadoPlan(sql),
    casos: await sql<{ id: string; titulo: string; area: string; cliente: string | null; actualizado_en: Date }>("select id,titulo,area,cliente,actualizado_en from casos where estado='activo' order by actualizado_en desc limit 6"),
    consultas: await sql<{ id: string; titulo: string; actualizado_en: Date }>("select id,titulo,actualizado_en from conversaciones c where tipo='consulta' and creado_por=usuario_actual() and exists(select 1 from turnos t where t.conversacion_id=c.id) order by actualizado_en desc limit 5"),
    borradores: await sql<{ id: string; titulo: string; tipo: string; verificacion: Verificacion | null }>("select id,titulo,tipo,verificacion from borradores where estado='borrador' order by actualizado_en desc limit 6"),
  }));
  const p = d.plan;
  return (
    <div className="grid gap-10">
      <section className="grid gap-4">
        <h1 className="text-[1.75rem]">Hola, {s.usuario.nombre.split(" ")[0]}. ¿Qué hay que resolver hoy?</h1>
        <form action="/app/asistente" className="grid max-w-3xl gap-3"><label className="sr-only" htmlFor="q">Tu consulta</label>
          <textarea id="q" name="q" rows={3} required maxLength={4000} className="entrada" placeholder="Describe el problema jurídico" />
          <div className="flex flex-wrap gap-2"><button className="boton boton-principal">Preguntar</button><Link className="boton" href="/app/casos/nuevo">Caso nuevo</Link><Link className="boton" href="/app/redaccion/nuevo">Documento nuevo</Link><Link className="boton" href="/app/verificador">Verificar citas</Link></div></form>
      </section>
      <div className="grid gap-10 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <section className="min-w-0"><h2 className="mb-2 text-lg">Casos activos</h2>
          {d.casos.length ? <ul>{d.casos.map((c) => <Fila key={c.id} href={`/app/casos/${c.id}`} titulo={c.titulo} detalle={[c.area, c.cliente].filter(Boolean).join(", ")} lado={<time className="shrink-0 text-sm text-tinta-media">{fecha(c.actualizado_en)}</time>} />)}</ul>
            : <Vacio accion={<Link className="boton" href="/app/casos/nuevo">Crear un caso</Link>}>Empieza por un caso real: escribe los hechos, sube los documentos y pide el análisis.</Vacio>}</section>
        <section className="min-w-0"><h2 className="mb-2 text-lg">Escritos por aprobar</h2>
          {d.borradores.length ? <ul>{d.borradores.map((b) => { const r = b.verificacion && resumenVerificacion(b.verificacion); return <Fila key={b.id} href={`/app/redaccion/${b.id}`} titulo={b.titulo} detalle={nombreDocumento(b.tipo)} lado={r ? <span className="sello" data-tono={r.tono}>{r.texto}</span> : <span className="text-sm text-tinta-media">Sin redactar</span>} />; })}</ul> : <p className="text-tinta-media">Nada pendiente.</p>}</section>
        <section className="min-w-0"><h2 className="mb-2 text-lg">Tus consultas</h2>
          {d.consultas.length ? <ul>{d.consultas.map((c) => <Fila key={c.id} href={`/app/asistente/${c.id}`} titulo={c.titulo} lado={<time className="shrink-0 text-sm text-tinta-media">{fecha(c.actualizado_en)}</time>} />)}</ul> : <p className="text-tinta-media">Aún no has hecho ninguna.</p>}</section>
        <section><h2 className="mb-2 text-lg">Tu plan este mes</h2><p>{p.usadas} de {p.limite} consultas usadas.</p>{p.plan === "prueba" && <p className={p.vencido ? "aviso aviso-atento mt-2" : "text-tinta-media"}>La prueba {p.vencido ? "terminó" : "termina"} el {fecha(p.pruebaHasta)}. <Link className="enlace" href="/app/ajustes">Ver planes</Link></p>}</section>
      </div>
    </div>
  );
}
