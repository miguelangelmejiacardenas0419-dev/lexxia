import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Salir } from "@/components/acceso";
import { Enviar, Formulario } from "@/components/formulario";
import { crearFirma } from "@/lib/acciones/firma";
import { leerSesion } from "@/lib/sesion";

export const metadata: Metadata = { title: "Crear firma" };
export default async function CrearFirma() {
  const s = await leerSesion();
  if (!s) redirect("/ingresar");
  if (s !== "sin_firma") redirect("/app");
  return (
    <>
      <div className="grid gap-2">
        <h1 className="text-2xl">Pon nombre a tu firma</h1>
        <p>Será el espacio de tus casos. Podrás invitar colegas después. Si ejerces por tu cuenta, usa tu nombre.</p>
      </div>
      <Formulario accion={crearFirma}>
        <label className="campo">Nombre de la firma<input className="entrada" name="nombre" required maxLength={120} autoComplete="organization" /></label>
        <label className="flex items-start gap-3 text-[.9375rem]">
          <input type="checkbox" name="terminos" required className="mt-1 size-4 accent-tapete" />
          <span>Entiendo que LexIA es una herramienta de apoyo, que debo revisar cada resultado antes de usarlo y que los documentos que suba se procesan con la API de Claude. Autorizo el tratamiento de mis datos para prestar el servicio.</span>
        </label>
        <Enviar ocupado="Creando…">Crear firma</Enviar>
      </Formulario>
      <p className="text-[.9375rem]"><Salir>Ingresar con otra cuenta</Salir></p>
    </>
  );
}
