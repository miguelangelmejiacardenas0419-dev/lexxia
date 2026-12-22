"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { Resultado } from "@/components/formulario";
import { conFirma } from "../db";
import { AREAS } from "../estados";
import { auditar, estadoPlan } from "../firma";
import { PLANES } from "../planes";
import { exigirSesion } from "../sesion";

const opcional = (max: number) => z.string().trim().max(max).transform((v) => v || null);
const Caso = z.object({
  titulo: z.string().trim().min(1, "Escribe un título para el caso.").max(200),
  area: z.enum(AREAS, "Elige un área."),
  radicado: opcional(60), cliente: opcional(200), contraparte: opcional(200), despacho: opcional(200),
  hechos: z.string().trim().max(30_000, "Los hechos superan los 30.000 caracteres. Súbelos como documento."),
});
const leer = (d: FormData) => Caso.safeParse(Object.fromEntries(Object.keys(Caso.shape).map((k) => [k, String(d.get(k) ?? "")])));
const primero = (e: z.ZodError) => ({ error: e.issues[0].message });

export async function guardarCaso(id: string | null, _: Resultado, d: FormData): Promise<Resultado> {
  const s = await exigirSesion();
  const p = leer(d);
  if (!p.success) return primero(p.error);
  const c = p.data, valores = [c.titulo, c.area, c.radicado, c.cliente, c.contraparte, c.despacho, c.hechos];
  const r = await conFirma(s.ambito, async (sql) => {
    if (!id) {
      const { plan } = await estadoPlan(sql);
      const [{ n }] = await sql<{ n: number }>("select count(*) n from casos where estado='activo'");
      if (n >= PLANES[plan].casos) return { error: `El plan ${PLANES[plan].nombre} admite ${PLANES[plan].casos} casos activos. Archiva uno o amplía el plan.` };
    }
    const [f] = await sql<{ id: string }>(
      id ? "update casos set titulo=$1,area=$2,radicado=$3,cliente=$4,contraparte=$5,despacho=$6,hechos=$7,actualizado_en=now() where id=$8 returning id"
         : "insert into casos (firma_id,titulo,area,radicado,cliente,contraparte,despacho,hechos,creado_por) values (firma_actual(),$1,$2,$3,$4,$5,$6,$7,$8) returning id",
      [...valores, id ?? s.usuario.id]);
    if (!f) return { error: "El caso ya no existe." };
    await auditar(sql, { usuarioId: s.usuario.id, accion: id ? "caso.editar" : "caso.crear", entidad: "caso", id: f.id });
    return { id: f.id };
  });
  if ("error" in r) return { error: r.error };
  if (!id) redirect(`/app/casos/${r.id}`);
  revalidatePath(`/app/casos/${id}`);
  return { aviso: "Caso guardado." };
}

export async function archivarCaso(id: string, archivar: boolean): Promise<void> {
  const s = await exigirSesion();
  await conFirma(s.ambito, async (sql) => {
    await sql("update casos set estado=$2, actualizado_en=now() where id=$1", [id, archivar ? "archivado" : "activo"]);
    await auditar(sql, { usuarioId: s.usuario.id, accion: archivar ? "caso.archivar" : "caso.reactivar", entidad: "caso", id });
  });
  revalidatePath("/app", "layout");
}

export async function eliminarCaso(id: string, _: Resultado): Promise<Resultado> {
  const s = await exigirSesion();
  if (!s.administra) return { error: "Solo quien administra la firma puede eliminar casos. Puedes archivarlo." };
  await conFirma(s.ambito, async (sql) => {
    const [c] = await sql<{ titulo: string }>("delete from casos where id=$1 returning titulo", [id]);
    if (c) await auditar(sql, { usuarioId: s.usuario.id, accion: "caso.eliminar", entidad: "caso", id, detalle: { titulo: c.titulo } });
  });
  redirect("/app/casos");
}

export async function eliminarDocumento(id: string, _: Resultado): Promise<Resultado> {
  const s = await exigirSesion();
  await conFirma(s.ambito, async (sql) => {
    const [d] = await sql<{ nombre: string; caso_id: string }>("delete from documentos where id=$1 returning nombre, caso_id", [id]);
    if (d) await auditar(sql, { usuarioId: s.usuario.id, accion: "documento.eliminar", entidad: "caso", id: d.caso_id, detalle: { nombre: d.nombre } });
  });
  revalidatePath("/app/casos", "layout");
  return null;
}
