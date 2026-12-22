import type { Metadata } from "next";
import Link from "next/link";
import { FormularioAcceso } from "@/components/acceso";

export const metadata: Metadata = { title: "Recuperar contraseña" };
export default function Recuperar() {
  return (
    <>
      <div className="grid gap-2"><h1 className="text-2xl">Recupera tu contraseña</h1><p>Te enviaremos un enlace para elegir otra.</p></div>
      <FormularioAcceso modo="recuperar" />
      <p className="text-[.9375rem]"><Link className="enlace" href="/ingresar">Volver a ingresar</Link></p>
    </>
  );
}
