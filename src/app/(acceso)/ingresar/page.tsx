import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { FormularioAcceso } from "@/components/acceso";
import { usuarioActual } from "@/lib/sesion";

export const metadata: Metadata = { title: "Ingresar" };
export default async function Ingresar() {
  if (await usuarioActual()) redirect("/app");
  return (
    <>
      <h1 className="text-2xl">Ingresa a tu firma</h1>
      <FormularioAcceso modo="ingresar" />
      <p className="flex flex-wrap justify-between gap-2 text-[.9375rem]"><Link className="enlace" href="/recuperar">Olvidé mi contraseña</Link><Link className="enlace" href="/registro">Crear una cuenta</Link></p>
    </>
  );
}
