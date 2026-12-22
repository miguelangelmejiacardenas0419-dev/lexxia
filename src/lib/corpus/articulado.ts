import { normalizarArticulo } from "./referencias";

export type ArticuloLeido = { numero: string; epigrafe: string; bloques: string[]; estado: "vigente" | "derogado" | "inexequible" };

/** Separa el texto de una norma en artículos. Solo cuenta un encabezado al comienzo de un renglón. */
export function partirArticulos(texto: string): ArticuloLeido[] {
  const cabeza = /^[ \t]*(?:ART[IÍ]CULO|Art[ií]culo|ART\.|Art\.)[ \t]+(\d{1,4}(?:[-–]\d{1,2})?(?:[ ]?[A-Z](?![A-Za-zÁÉÍÓÚáéíóú]))?|[ÚU]NICO)[ \t]*[°ºo]?[ \t]*[.:\-–—]*[ \t]*/gm;
  const inicios = [...texto.replace(/\r\n?/g, "\n").matchAll(cabeza)];
  const limpio = texto.replace(/\r\n?/g, "\n");
  const vistos = new Map<string, ArticuloLeido>();
  inicios.forEach((m, i) => {
    const cuerpo = limpio.slice(m.index + m[0].length, inicios[i + 1]?.index ?? limpio.length)
      // El título, capítulo o sección que sigue al artículo no le pertenece.
      .replace(/\n\s*(?:LIBRO|T[IÍ]TULO|CAP[IÍ]TULO|SECCI[OÓ]N)\s+[IVXLC\d]+[\s\S]*$/, "").trim();
    // El epígrafe es la primera frase, si es corta y va en mayúsculas o seguida de más texto.
    const e = /^([^\n.]{3,160})\.(?:\s|$)/.exec(cuerpo);
    const resto = e ? cuerpo.slice(e[0].length).trim() : cuerpo;
    const conEpigrafe = Boolean(e && resto && (e[1] === e[1].toUpperCase() || resto.length > 40));
    const numero = /NICO/.test(m[1]) ? "UNICO" : normalizarArticulo(m[1]);
    const bloques = (conEpigrafe ? resto : cuerpo).split(/\n{1,}/).map((b) => b.replace(/\s+/g, " ").trim()).filter(Boolean);
    const inicio = cuerpo.slice(0, 220);
    const estado = /inexequible/i.test(inicio) && cuerpo.length < 500 ? "inexequible" : /derogado/i.test(inicio) && cuerpo.length < 500 ? "derogado" : "vigente";
    // Los artículos transitorios o transcritos repiten números: vale la primera aparición.
    if (bloques.length && !vistos.has(numero)) vistos.set(numero, { numero, epigrafe: conEpigrafe ? e![1].trim() : "", bloques, estado });
  });
  return [...vistos.values()];
}
