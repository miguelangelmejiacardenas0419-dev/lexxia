import type { Metadata } from "next";
import { Cabecera } from "@/components/cabecera";
import { Verificador } from "@/components/verificador";

export const metadata: Metadata = { title: "Verificador" };
export default function PaginaVerificador() {
  return (<><Cabecera titulo="Verificador de citas" />
    <p className="mb-7 max-w-[66ch]">Comprueba si las leyes, decretos y sentencias de un texto existen y siguen vigentes. Se contrasta con los registros oficiales, sin IA, y no descuenta consultas de tu plan. Confirma que la cita existe; que diga lo que el texto le atribuye tienes que leerlo tú.</p>
    <Verificador /></>);
}
