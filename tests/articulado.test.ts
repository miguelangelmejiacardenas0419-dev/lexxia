import { expect, it } from "vitest";
import { partirArticulos } from "@/lib/corpus/articulado";

const NORMA = `LEY DE PRUEBA
TÍTULO I
Artículo 1°. Objeto. La presente ley regula un caso inventado para comprobar el lector de normas.
Se aplica conforme al
artículo 5 de otra norma, que no es un encabezado.
Parágrafo. No rige fuera de esta prueba.

CAPÍTULO II
De otra cosa
ARTÍCULO 2o. DEFINICIONES. Para esta ley:
1. Uno.
2. Dos.
Artículo 2A. Texto sin epígrafe
Artículo 3. Derogado por la Ley 1 de 2000.
Artículo 1. Repetido en un transitorio.`;

it("separa artículos, epígrafes y estados", () => {
  const a = partirArticulos(NORMA);
  expect(a.map((x) => x.numero)).toEqual(["1", "2", "2A", "3"]);
  expect(a[0].epigrafe).toBe("Objeto");
  expect(a[0].bloques.at(-1)).toBe("Parágrafo. No rige fuera de esta prueba.");
  expect(a[1]).toMatchObject({ epigrafe: "DEFINICIONES", bloques: ["Para esta ley:", "1. Uno.", "2. Dos."] });
  expect(a[3].estado).toBe("derogado");
});
