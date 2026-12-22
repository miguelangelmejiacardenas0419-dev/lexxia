"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { Resultado } from "@/components/formulario";
import { verificarBorrador } from "../agente/turno";
import { PENDIENTES } from "../corpus/verificador";
import { conFirma, type Sql } from "../db";
import { nombreDocumento, PLACEHOLDER, TIPOS_DOCUMENTO } from "../estados";
import { auditar, estadoPlan } from "../firma";
import { exigirSesion } from "../sesion";

const uuid = z.uuid();
const corto = (t: string) => (t.length > 90 ? `${t.slice(0, 88).trimEnd()}…` : t);

async function insertarConversacion(sql: Sql, usuarioId: string, tipo: string, titulo: string, casoId: string | null) {
  const { busquedaWeb } = await estadoPlan(sql);
  const [c] = await sql<{ id: string }>(
    "insert into conversaciones (firma_id,caso_id,tipo,titulo,busqueda_web,creado_por) values (firma_actual(),$1,$2,$3,$4,$5) returning id", [casoId, tipo, corto(titulo), busquedaWeb, usuarioId]);
  return c.id;
}

export async function nuevaConversacion(pregunta: string, casoId: string | null): Promise<string> {
  const s = await exigirSesion();
  return conFirma(s.ambito, (sql) => insertarConversacion(sql, s.usuario.id, "consulta", pregunta.trim().split("\n")[0] || "Consulta", casoId && uuid.parse(casoId)));
}
export async function nuevoAnalisis(casoId: string): Promise<string> {
  const s = await exigirSesion();
  return conFirma(s.ambito, (sql) => insertarConversacion(sql, s.usuario.id, "analisis", "Análisis del caso", uuid.parse(casoId)));
}
export async function eliminarConversacion(id: string, _: Resultado): Promise<Resultado> {
  const s = await exigirSesion();
  await conFirma(s.ambito, async (sql) => {
    const r = await sql("delete from conversaciones where id=$1 and (creado_por=usuario_actual() or $2) returning id", [id, s.administra]);
    if (r.length) await auditar(sql, { usuarioId: s.usuario.id, accion: "conversacion.eliminar", entidad: "conversacion", id });
  });
  redirect("/app/asistente");
}

export async function nuevoBorrador(d: { tipo: string; titulo: string; instrucciones: string; casoId: string | null }) {
  const s = await exigirSesion();
  const p = z.object({ tipo: z.enum(TIPOS_DOCUMENTO.map((t) => t.id)), titulo: z.string().trim().max(200), instrucciones: z.string().trim().min(10).max(12_000), casoId: uuid.nullable() }).parse(d);
  const titulo = p.titulo || nombreDocumento(p.tipo);
  return conFirma(s.ambito, async (sql) => {
    const conversacionId = await insertarConversacion(sql, s.usuario.id, "redaccion", titulo, p.casoId);
    const [b] = await sql<{ id: string }>(
      "insert into borradores (firma_id,caso_id,conversacion_id,tipo,titulo,instrucciones,creado_por) values (firma_actual(),$1,$2,$3,$4,$5,$6) returning id",
      [p.casoId, conversacionId, p.tipo, titulo, p.instrucciones, s.usuario.id]);
    return { id: b.id, conversacionId };
  });
}

type Fila = { conversacion_id: string | null; contenido: string; version: number; resueltas: Record<string, unknown> };
const fila = (sql: Sql, id: string) => sql<Fila>("select conversacion_id,contenido,version,resueltas from borradores where id=$1", [id]).then((r) => r[0]);

export async function guardarBorrador(id: string, version: number, contenido: string): Promise<Resultado> {
  const s = await exigirSesion();
  if (!contenido.trim()) return { error: "El documento no puede quedar vacío." };
  if (contenido.length > 400_000) return { error: "El documento es demasiado largo." };
  const b = await conFirma(s.ambito, (sql) => fila(sql, id));
  if (!b) return { error: "El documento ya no existe." };
  const v = await verificarBorrador(s.ambito, b.conversacion_id, contenido);
  const ok = await conFirma(s.ambito, async (sql) => {
    const r = await sql(
      "update borradores set contenido=$3, verificacion=$4, version=version+1, estado='borrador', aprobado_por=null, aprobado_en=null, actualizado_en=now() where id=$1 and version=$2 returning id", [id, version, contenido, v]);
    if (!r.length) return false;
    await sql("insert into borrador_versiones (firma_id,borrador_id,version,contenido,origen,autor_id) values (firma_actual(),$1,$2,$3,'persona',$4)", [id, version + 1, contenido, s.usuario.id]);
    await auditar(sql, { usuarioId: s.usuario.id, accion: "borrador.editar", entidad: "borrador", id, detalle: { version: version + 1 } });
    return true;
  });
  if (!ok) return { error: "Alguien guardó otra versión mientras editabas. Copia tus cambios, recarga la página y vuelve a aplicarlos." };
  revalidatePath(`/app/redaccion/${id}`);
  return { aviso: "Guardado. Las citas se volvieron a comprobar." };
}

/** El abogado declara que comprobó por su cuenta una cita que el sistema no pudo confirmar. Queda a su nombre. */
export async function resolverCita(id: string, clave: string, resuelta: boolean): Promise<void> {
  const s = await exigirSesion();
  await conFirma(s.ambito, async (sql) => {
    if (resuelta) await sql("update borradores set resueltas = resueltas || jsonb_build_object($2::text, $3::jsonb) where id=$1 and estado='borrador'", [id, clave, JSON.stringify({ por: s.usuario.nombre, en: new Date().toISOString() })]);
    else await sql("update borradores set resueltas = resueltas - $2::text where id=$1 and estado='borrador'", [id, clave]);
    await auditar(sql, { usuarioId: s.usuario.id, accion: resuelta ? "cita.comprobada_por_abogado" : "cita.reabrir", entidad: "borrador", id, detalle: { clave } });
  });
  revalidatePath(`/app/redaccion/${id}`);
}

export async function aprobarBorrador(id: string, version: number, _: Resultado): Promise<Resultado> {
  const s = await exigirSesion();
  const b = await conFirma(s.ambito, (sql) => fila(sql, id));
  if (!b || b.version !== version) return { error: "El documento cambió. Recarga la página y revísalo de nuevo." };
  // Se comprueba otra vez en el servidor: la aprobación no depende de lo que muestre la pantalla.
  const v = await verificarBorrador(s.ambito, b.conversacion_id, b.contenido);
  const abiertas = [...v.citas.filter((c) => PENDIENTES.includes(c.estado)).map((c) => c.clave), ...v.literales.filter((l) => !l.encontrada).map((l) => `literal:${l.texto.slice(0, 120)}`)].filter((k) => !(k in b.resueltas));
  const huecos = b.contenido.match(PLACEHOLDER)?.length ?? 0;
  const faltan = [abiertas.length && `${abiertas.length} ${abiertas.length === 1 ? "cita" : "citas"} por comprobar`, huecos && `${huecos} ${huecos === 1 ? "dato" : "datos"} por completar`].filter(Boolean);
  const actualizado = await conFirma(s.ambito, async (sql) => {
    await sql("update borradores set verificacion=$2 where id=$1", [id, v]);
    if (faltan.length) return true;
    const r = await sql("update borradores set estado='aprobado', aprobado_por=$3, aprobado_en=now() where id=$1 and version=$2 returning id", [id, version, s.usuario.id]);
    if (r.length) await auditar(sql, { usuarioId: s.usuario.id, accion: "borrador.aprobar", entidad: "borrador", id, detalle: { version, resueltas: Object.keys(b.resueltas) } });
    return r.length > 0;
  });
  revalidatePath(`/app/redaccion/${id}`);
  if (faltan.length) return { error: `Todavía hay ${faltan.join(" y ")}.` };
  return actualizado ? null : { error: "El documento cambió. Recarga la página y revísalo de nuevo." };
}

export async function eliminarBorrador(id: string, _: Resultado): Promise<Resultado> {
  const s = await exigirSesion();
  await conFirma(s.ambito, async (sql) => {
    const [b] = await sql<{ titulo: string }>("delete from borradores where id=$1 and (creado_por=usuario_actual() or $2) returning titulo", [id, s.administra]);
    if (b) await auditar(sql, { usuarioId: s.usuario.id, accion: "borrador.eliminar", entidad: "borrador", id, detalle: { titulo: b.titulo } });
  });
  redirect("/app/redaccion");
}
