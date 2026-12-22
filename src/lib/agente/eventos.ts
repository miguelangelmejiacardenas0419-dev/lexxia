import type { Verificacion } from "../corpus/verificador";

export type Cita = { fuente: string; pasaje: string };
export type FuenteVisible = { etiqueta: string; tipo: string; titulo: string; url: string | null };

/** Lo que el servidor transmite al navegador durante un turno, una línea JSON por evento. */
export type Evento =
  | { t: "inicio"; conversacionId: string }
  | { t: "paso"; texto: string }
  | { t: "texto"; d: string }
  | { t: "cita"; cita: Cita }
  | { t: "limpiar"; motivo: "narracion" | "correccion" }
  | { t: "fin"; respuesta: Respuesta; fuentes: FuenteVisible[]; destino?: string }
  | { t: "error"; mensaje: string };

/** El texto lleva marcas ⟦n⟧ que apuntan a citas[n]. */
export type Respuesta = { texto: string; citas: Cita[]; verificacion: Verificacion; incompleta: boolean };

export const marca = (n: number) => `⟦${n}⟧`;
export const sinMarcas = (t: string) => t.replace(/⟦\d+⟧/g, "");
