import { z } from "zod";

const punto = z.object({ titulo: z.string(), desarrollo: z.string(), fuentes: z.array(z.string()) });

export const Analisis = z.object({
  resumen: z.string().describe("Situación y conclusión en un párrafo"),
  problemas: z.array(z.string()).describe("Problemas jurídicos, formulados como pregunta"),
  a_favor: z.array(punto).describe("Argumentos que favorecen al cliente"),
  en_contra: z.array(punto).describe("Argumentos previsibles de la contraparte"),
  riesgos: z.array(
    z.object({
      titulo: z.string(),
      nivel: z.enum(["alto", "medio", "bajo"]),
      desarrollo: z.string(),
      mitigacion: z.string(),
      fuentes: z.array(z.string()),
    }),
  ),
  terminos: z.array(z.object({ asunto: z.string(), plazo: z.string(), estado: z.string(), fuentes: z.array(z.string()) })),
  vacios: z.array(z.string()).describe("Pruebas, datos o fuentes que faltan"),
  estrategia: z.array(z.string()).describe("Siguientes pasos en orden de prioridad"),
});
export type Analisis = z.infer<typeof Analisis>;

/** Devuelve los defectos que impiden aceptar el análisis; vacío si es válido. */
export function defectos(a: Analisis, existe: (etiqueta: string) => boolean): string[] {
  const fallos: string[] = [];
  const revisar = (donde: string, fuentes: string[], exigir: boolean) => {
    const falsas = fuentes.filter((f) => !existe(f));
    if (falsas.length) fallos.push(`${donde}: ${falsas.join(", ")} no corresponde a ninguna fuente consultada.`);
    if (exigir && !fuentes.length) fallos.push(`${donde}: falta la fuente que lo respalda; añádela o pásalo a "vacios".`);
  };
  a.a_favor.forEach((p) => revisar(`A favor «${p.titulo}»`, p.fuentes, true));
  a.en_contra.forEach((p) => revisar(`En contra «${p.titulo}»`, p.fuentes, true));
  a.riesgos.forEach((p) => revisar(`Riesgo «${p.titulo}»`, p.fuentes, false));
  a.terminos.forEach((p) => revisar(`Término «${p.asunto}»`, p.fuentes, true));
  return fallos;
}

export const textoDelAnalisis = (a: Analisis) =>
  [a.resumen, ...a.problemas, ...[...a.a_favor, ...a.en_contra].flatMap((p) => [p.titulo, p.desarrollo]),
    ...a.riesgos.flatMap((r) => [r.titulo, r.desarrollo, r.mitigacion]), ...a.terminos.flatMap((t) => [t.asunto, t.plazo, t.estado]), ...a.vacios, ...a.estrategia].join("\n");
