import "server-only";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { auth } from "./auth";
import { pool, type Ambito } from "./db";

export type Rol = "owner" | "admin" | "member";
export type Sesion = { ambito: Ambito; usuario: { id: string; nombre: string; correo: string }; firma: { id: string; nombre: string }; rol: Rol; administra: boolean };

export const usuarioActual = cache(async () => (await auth.api.getSession({ headers: await headers() }))?.user ?? null);

/** Null si no hay sesión. La pertenencia se comprueba en cada petición: retirar a alguien surte efecto al instante. */
export const leerSesion = cache(async (): Promise<Sesion | "sin_firma" | null> => {
  const s = await auth.api.getSession({ headers: await headers() });
  if (!s) return null;
  const { rows } = await pool.query(
    `select o.id, o.name, m.role from member m join organization o on o.id = m."organizationId" where m."userId"=$1 order by (o.id = $2) desc nulls last, m."createdAt" limit 1`,
    [s.user.id, s.session.activeOrganizationId ?? null]);
  const m = rows[0];
  if (!m) return "sin_firma";
  return {
    ambito: { firmaId: m.id, usuarioId: s.user.id },
    usuario: { id: s.user.id, nombre: s.user.name, correo: s.user.email },
    firma: { id: m.id, nombre: m.name },
    rol: m.role,
    administra: m.role !== "member",
  };
});

export async function exigirSesion(): Promise<Sesion> {
  const s = await leerSesion();
  if (!s) redirect("/ingresar");
  if (s === "sin_firma") redirect("/crear-firma");
  return s;
}

/** Para las rutas de API: responde con un código en lugar de redirigir. */
export async function sesionApi(req: Request): Promise<Sesion | Response> {
  const origen = req.headers.get("origin");
  if (req.method !== "GET" && origen !== new URL(process.env.BETTER_AUTH_URL ?? "http://localhost:3000").origin) return Response.json({ mensaje: "Origen no permitido." }, { status: 403 });
  const s = await leerSesion();
  return s && s !== "sin_firma" ? s : Response.json({ mensaje: "Tu sesión terminó. Vuelve a ingresar." }, { status: 401 });
}
