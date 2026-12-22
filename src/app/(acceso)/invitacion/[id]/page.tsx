import type { Metadata } from "next";
import Link from "next/link";
import { AceptarInvitacion, FormularioAcceso, Salir } from "@/components/acceso";
import { pool } from "@/lib/db";
import { usuarioActual } from "@/lib/sesion";

export const metadata: Metadata = { title: "Invitación", referrer: "no-referrer" };
export default async function Invitacion({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { rows } = await pool.query(
    `select i.email, o.name firma, exists(select 1 from "user" u where lower(u.email)=lower(i.email)) registrado
     from invitation i join organization o on o.id=i."organizationId" where i.id=$1 and i.status='pending' and i."expiresAt" > now()`, [id]);
  const i = rows[0] as { email: string; firma: string; registrado: boolean } | undefined;
  if (!i) return (<><h1 className="text-2xl">La invitación ya no sirve</h1><p>Venció, se canceló o ya se usó. Pide a tu firma que te envíe otra.</p></>);
  const u = await usuarioActual();
  if (u && u.email.toLowerCase() !== i.email.toLowerCase())
    return (<><h1 className="text-2xl">Esta invitación es para {i.email}</h1><p>Ingresaste como {u.email}.</p><p><Salir>Cerrar sesión para cambiar de cuenta</Salir></p></>);
  return (
    <>
      <h1 className="text-2xl">Únete a {i.firma}</h1>
      {u ? <AceptarInvitacion id={id} /> : (
        <>
          <p>{i.registrado ? "Ingresa con tu cuenta para aceptar." : "Crea tu cuenta para aceptar."}</p>
          <FormularioAcceso modo={i.registrado ? "ingresar" : "registro"} correo={i.email} destino={`/invitacion/${id}`} />
          {i.registrado && <p className="text-[.9375rem]"><Link className="enlace" href="/recuperar">Olvidé mi contraseña</Link></p>}
        </>
      )}
    </>
  );
}
