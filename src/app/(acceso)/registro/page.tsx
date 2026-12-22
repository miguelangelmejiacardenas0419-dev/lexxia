import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { FormularioAcceso } from "@/components/acceso";
import { PLANES } from "@/lib/planes";
import { usuarioActual } from "@/lib/sesion";

export const metadata: Metadata = { title: "Crear cuenta" };
export default async function Registro() {
  if (await usuarioActual()) redirect("/app");
  return (
    <>
      <div className="grid gap-2">
        <h1 className="text-2xl">Prueba LexIA 14 días</h1>
        <p>{PLANES.prueba.consultasMes} consultas y {PLANES.prueba.casos} casos, sin tarjeta.</p>
      </div>
      <FormularioAcceso modo="registro" destino="/crear-firma" />
      <p className="text-[.9375rem]">¿Ya tienes cuenta? <Link className="enlace" href="/ingresar">Ingresa</Link></p>
    </>
  );
}
