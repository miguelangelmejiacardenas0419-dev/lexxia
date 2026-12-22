import type { Metadata } from "next";
import { Cabecera } from "@/components/cabecera";
import { FormCaso } from "@/components/form-caso";

export const metadata: Metadata = { title: "Caso nuevo" };
export default function CasoNuevo() {
  return (<><Cabecera titulo="Caso nuevo" volver={{ href: "/app/casos", texto: "Casos" }} /><FormCaso /></>);
}
