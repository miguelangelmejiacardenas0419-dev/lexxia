import type { Metadata } from "next";
import Link from "next/link";
import { FormularioAcceso } from "@/components/acceso";

export const metadata: Metadata = { title: "Contraseña nueva", referrer: "no-referrer" };
export default async function Restablecer({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token } = await searchParams;
  return (
    <>
      <h1 className="text-2xl">Elige una contraseña nueva</h1>
      {token ? <FormularioAcceso modo="restablecer" token={token} /> : <p className="aviso aviso-atento">El enlace venció o está incompleto. <Link className="enlace" href="/recuperar">Pide uno nuevo</Link>.</p>}
    </>
  );
}
