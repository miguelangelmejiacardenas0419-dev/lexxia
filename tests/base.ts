import { randomUUID } from "node:crypto";
import pg from "pg";
import type { Ambito } from "@/lib/db";

/** Firmas de prueba en la base local. Todo se borra al terminar, por la cascada desde organization y user. */
export const admin = new pg.Pool({ connectionString: process.env.DATABASE_ADMIN_URL, max: 2 });
const creadas: Ambito[] = [];

export async function crearFirma(nombre: string): Promise<Ambito> {
  const a = { firmaId: `prueba_${randomUUID()}`, usuarioId: `prueba_${randomUUID()}` };
  creadas.push(a);
  await admin.query(`insert into "user" (id,name,email,"emailVerified","createdAt","updatedAt") values ($1,$2,$3,false,now(),now())`, [a.usuarioId, nombre, `${a.usuarioId}@prueba.test`]);
  await admin.query(`insert into organization (id,name,slug,"createdAt") values ($1,$2,$1,now())`, [a.firmaId, nombre]);
  await admin.query("insert into firma_config (firma_id, busqueda_web) values ($1, false)", [a.firmaId]);
  return a;
}
export async function limpiarFirmas() {
  await admin.query("delete from organization where id = any($1)", [creadas.map((a) => a.firmaId)]);
  await admin.query(`delete from "user" where id = any($1)`, [creadas.map((a) => a.usuarioId)]);
  await admin.end();
}
