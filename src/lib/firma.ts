import "server-only";
import type { Sql } from "./db";
import { PLANES, type Plan } from "./planes";

export type EstadoPlan = { plan: Plan; vencido: boolean; pruebaHasta: Date; usadas: number; limite: number; busquedaWeb: boolean };

export async function estadoPlan(sql: Sql): Promise<EstadoPlan> {
  const [c] = await sql<{ plan: Plan; prueba_hasta: Date; busqueda_web: boolean; usadas: number }>(
    `select plan, prueba_hasta, busqueda_web, (select count(*) from uso where creado_en >= date_trunc('month', now() at time zone 'America/Bogota') at time zone 'America/Bogota') as usadas from firma_config`);
  if (!c) throw new Error("La firma no tiene configuración");
  return { plan: c.plan, vencido: c.plan === "prueba" && c.prueba_hasta < new Date(), pruebaHasta: c.prueba_hasta, usadas: c.usadas, limite: PLANES[c.plan].consultasMes, busquedaWeb: c.busqueda_web };
}

export const auditar = (sql: Sql, a: { usuarioId: string; accion: string; entidad?: string; id?: string; detalle?: object }) =>
  sql("insert into auditoria (firma_id,usuario_id,accion,entidad,entidad_id,detalle) values (firma_actual(),$1,$2,$3,$4,$5)", [a.usuarioId, a.accion, a.entidad ?? null, a.id ?? null, a.detalle ?? {}]);
