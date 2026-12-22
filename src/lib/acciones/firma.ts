"use server";
import { randomUUID } from "node:crypto";
import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { Resultado } from "@/components/formulario";
import { auth } from "../auth";
import { correoConfigurado } from "../correo";
import { conFirma, pool } from "../db";
import { auditar, estadoPlan } from "../firma";
import { PLANES } from "../planes";
import { exigirSesion, usuarioActual } from "../sesion";

const SIN_PERMISO = { error: "Solo quien administra la firma puede hacer esto." };

export async function crearFirma(_: Resultado, d: FormData): Promise<Resultado> {
  const u = await usuarioActual();
  if (!u) redirect("/ingresar");
  const nombre = String(d.get("nombre") ?? "").trim().slice(0, 120);
  if (!nombre) return { error: "Escribe el nombre de la firma." };
  if (!d.get("terminos")) return { error: "Acepta las condiciones para continuar." };
  if ((await pool.query(`select 1 from member where "userId"=$1`, [u.id])).rowCount) redirect("/app");
  // Sin cabeceras: es una acción del servidor a nombre del usuario, no una petición suya a la API.
  const org = await auth.api.createOrganization({ body: { name: nombre, slug: randomUUID(), userId: u.id } });
  if (!org) return { error: "No se pudo crear la firma. Inténtalo de nuevo." };
  await conFirma({ firmaId: org.id, usuarioId: u.id }, async (sql) => {
    await sql("insert into firma_config (firma_id, acepto_terminos) values (firma_actual(), now())");
    await auditar(sql, { usuarioId: u.id, accion: "firma.crear" });
  });
  redirect("/app");
}

export async function invitar(_: Resultado, d: FormData): Promise<Resultado> {
  const s = await exigirSesion();
  if (!s.administra) return SIN_PERMISO;
  const p = z.object({ correo: z.email(), rol: z.enum(["member", "admin"]) }).safeParse({ correo: String(d.get("correo") ?? "").trim().toLowerCase(), rol: d.get("rol") });
  if (!p.success) return { error: "Revisa el correo: no parece una dirección válida." };
  const { plan } = await conFirma(s.ambito, estadoPlan);
  const { rows: [n] } = await pool.query(
    `select (select count(*) from member where "organizationId"=$1) + (select count(*) from invitation where "organizationId"=$1 and status='pending' and "expiresAt">now() and lower(email)<>$2) total`, [s.firma.id, p.data.correo]);
  if (Number(n.total) >= PLANES[plan].usuarios) return { error: `El plan ${PLANES[plan].nombre} admite ${PLANES[plan].usuarios} ${PLANES[plan].usuarios === 1 ? "usuario" : "usuarios"}, contando las invitaciones pendientes.` };
  try {
    await auth.api.createInvitation({ body: { email: p.data.correo, role: p.data.rol, organizationId: s.firma.id }, headers: await headers() });
  } catch (e) {
    console.error("[invitar]", e);
    return { error: "No se pudo invitar. Comprueba que esa persona no pertenezca ya a la firma." };
  }
  await conFirma(s.ambito, (sql) => auditar(sql, { usuarioId: s.usuario.id, accion: "equipo.invitar", detalle: { correo: p.data.correo, rol: p.data.rol } }));
  revalidatePath("/app/equipo");
  return { aviso: correoConfigurado() ? `Invitación enviada a ${p.data.correo}.` : "Invitación creada. Copia el enlace de la lista y envíalo tú: el servidor no tiene correo configurado." };
}

export async function cancelarInvitacion(id: string, _: Resultado): Promise<Resultado> {
  const s = await exigirSesion();
  if (!s.administra) return SIN_PERMISO;
  await pool.query(`update invitation set status='canceled' where id=$1 and "organizationId"=$2 and status='pending'`, [id, s.firma.id]);
  await conFirma(s.ambito, (sql) => auditar(sql, { usuarioId: s.usuario.id, accion: "equipo.cancelar_invitacion", id }));
  revalidatePath("/app/equipo");
  return null;
}

export async function retirarMiembro(miembroId: string, _: Resultado): Promise<Resultado> {
  const s = await exigirSesion();
  if (!s.administra) return SIN_PERMISO;
  try {
    await auth.api.removeMember({ body: { memberIdOrEmail: miembroId, organizationId: s.firma.id }, headers: await headers() });
  } catch {
    return { error: "No se pudo retirar. La firma debe conservar al menos una persona propietaria." };
  }
  await conFirma(s.ambito, (sql) => auditar(sql, { usuarioId: s.usuario.id, accion: "equipo.retirar", id: miembroId }));
  revalidatePath("/app/equipo");
  return null;
}

export async function guardarAjustes(_: Resultado, d: FormData): Promise<Resultado> {
  const s = await exigirSesion();
  if (!s.administra) return SIN_PERMISO;
  const web = d.get("busqueda_web") === "on";
  await conFirma(s.ambito, async (sql) => {
    await sql("update firma_config set busqueda_web=$1", [web]);
    await auditar(sql, { usuarioId: s.usuario.id, accion: "ajustes.busqueda_web", detalle: { activa: web } });
  });
  revalidatePath("/app/ajustes");
  return { aviso: "Ajustes guardados. Se aplican a las conversaciones nuevas." };
}
