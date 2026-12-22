import type { Metadata } from "next";
import { Cabecera } from "@/components/cabecera";
import { Enviar, Formulario } from "@/components/formulario";
import { cancelarInvitacion, invitar, retirarMiembro } from "@/lib/acciones/firma";
import { conFirma, pool } from "@/lib/db";
import { fecha } from "@/lib/estados";
import { estadoPlan } from "@/lib/firma";
import { PLANES } from "@/lib/planes";
import { exigirSesion } from "@/lib/sesion";

export const metadata: Metadata = { title: "Equipo" };
const ROL: Record<string, string> = { owner: "Propietario", admin: "Administra", member: "Abogado" };
export default async function Equipo() {
  const s = await exigirSesion();
  const { plan } = await conFirma(s.ambito, estadoPlan);
  const { rows: miembros } = await pool.query<{ id: string; rol: string; nombre: string; correo: string; usuario: string }>(`select m.id,m.role rol,u.name nombre,u.email correo,u.id usuario from member m join "user" u on u.id=m."userId" where m."organizationId"=$1 order by m."createdAt"`, [s.firma.id]);
  const { rows: invitaciones } = s.administra ? await pool.query<{ id: string; correo: string; vence: Date }>(`select id,email correo,"expiresAt" vence from invitation where "organizationId"=$1 and status='pending' and "expiresAt">now() order by "expiresAt" desc`, [s.firma.id]) : { rows: [] };
  return (
    <>
      <Cabecera titulo="Equipo" />
      <div className="grid max-w-4xl gap-10">
        <section><h2 className="mb-2 text-lg">{miembros.length} de {PLANES[plan].usuarios} usuarios del plan {PLANES[plan].nombre}</h2>
          <ul>{miembros.map((m) => (
            <li key={m.id} className="flex flex-wrap items-center justify-between gap-3 border-b border-mesa-honda py-3"><div className="min-w-0"><p className="font-semibold">{m.nombre}{m.usuario === s.usuario.id && " (tú)"}</p><p className="truncate text-sm text-tinta-media">{m.correo}</p></div>
              <div className="flex items-center gap-4 text-[.9375rem]"><span>{ROL[m.rol] ?? m.rol}</span>
                {s.administra && m.rol !== "owner" && m.usuario !== s.usuario.id && <Formulario accion={retirarMiembro.bind(null, m.id)} className="contents" confirmar={`¿Retirar a ${m.nombre}? Pierde el acceso de inmediato; sus casos y escritos se quedan en la firma.`}><Enviar className="enlace text-sm" ocupado="Retirando…">Retirar</Enviar></Formulario>}</div></li>))}</ul></section>
        {s.administra && <section className="grid gap-4"><h2 className="text-lg">Invitar a un colega</h2>
          <Formulario accion={invitar} limpiar className="grid gap-4"><div className="flex flex-wrap items-end gap-3">
            <label className="campo grow basis-64">Correo<input className="entrada" type="email" name="correo" required /></label>
            <label className="campo">Rol<select className="entrada" name="rol" defaultValue="member"><option value="member">Abogado</option><option value="admin">Administra</option></select></label>
            <Enviar ocupado="Invitando…">Invitar</Enviar></div></Formulario>
          {invitaciones.length > 0 && <ul>{invitaciones.map((i) => (
            <li key={i.id} className="flex flex-wrap items-center justify-between gap-3 border-b border-mesa-honda py-3"><div className="min-w-0"><p className="font-semibold">{i.correo}</p><p className="text-sm wrap-anywhere text-tinta-media">Vence el {fecha(i.vence)}. Enlace: <span className="select-all text-tinta">{`${process.env.BETTER_AUTH_URL ?? ""}/invitacion/${i.id}`}</span></p></div>
              <Formulario accion={cancelarInvitacion.bind(null, i.id)} className="contents"><Enviar className="enlace text-sm" ocupado="Cancelando…">Cancelar</Enviar></Formulario></li>))}</ul>}
        </section>}
      </div>
    </>
  );
}
