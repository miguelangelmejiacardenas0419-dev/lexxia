import { describe, expect, it } from "vitest";
import { extraerReferencias } from "@/lib/corpus/referencias";

const claves = (t: string) => extraerReferencias(t).map((r) => r.clave);

describe("extracción de referencias", () => {
  it.each([
    ["Ley 1564 de 2012", ["LEY:1564:2012"]],
    ["la Ley 1.564 de 2012", ["LEY:1564:2012"]],
    ["artículo 82 de la Ley 1564 de 2012", ["LEY:1564:2012:82"]],
    ["art. 5º de la Ley 1010 de 2006", ["LEY:1010:2006:5"]],
    ["artículo 121, numeral 3 de la Ley 1437 de 2011", ["LEY:1437:2011:121"]],
    ["Ley 1564 del 12 de julio de 2012", ["LEY:1564:2012"]],
    ["Decreto Ley 2591 de 1991", ["DECRETO:2591:1991"]],
    ["Decreto 1072 de 2015", ["DECRETO:1072:2015"]],
    ["Resolución No. 0312 de 2019", ["RESOLUCION:312:2019"]],
    ["Acto Legislativo 01 de 2005", ["ACTO LEGISLATIVO:1:2005"]],
    ["Ley Estatutaria 1581 de 2012", ["LEY:1581:2012"]],
  ])("normas: %s", (t, esperado) => expect(claves(t)).toEqual(esperado));

  it.each([
    ["artículo 82 del Código General del Proceso", ["ley_1564_2012:82"]],
    ["art. 86 de la Constitución Política", ["constitucion_politica_1991:86"]],
    ["artículo 29 C.P.", ["constitucion_politica_1991:29"]],
    ["artículo 64 del CST", ["codigo_sustantivo_trabajo:64"]],
    ["artículo 138 del CPACA", ["ley_1437_2011:138"]],
    ["artículo 1602 del Código Civil", ["codigo_civil:1602"]],
    ["artículo 306 del C.P.A.C.A.", ["ley_1437_2011:306"]],
    ["artículo 82 del C.G.P.", ["ley_1564_2012:82"]],
  ])("códigos: %s", (t, esperado) => expect(claves(t)).toEqual(esperado));

  it.each([
    ["Sentencia T-760 de 2008", ["T-760/08"]],
    ["sentencia C-355/06", ["C-355/06"]],
    ["SU-061 de 2023", ["SU-061/23"]],
    ["T-012/92", ["T-012/92"]],
    ["T-999A de 2001", ["T-999A/01"]],
    ["SL1360-2018", ["SL1360-2018"]],
    ["T-025 del 22 de enero de 2004", ["T-025/04"]],
  ])("jurisprudencia: %s", (t, esperado) => expect(claves(t)).toEqual(esperado));

  it("no inventa referencias en texto corriente", () => {
    expect(claves("El contrato vence en 2024. Pagó $1.564.000 el 12 de julio de 2012, ley del embudo, apto. T-4.")).toEqual([]);
  });

  it("separa varias referencias en una misma frase", () => {
    expect(claves("Según el artículo 86 de la Constitución, el Decreto 2591 de 1991 y las sentencias T-760 de 2008 y SU-061 de 2023.")).toEqual([
      "constitucion_politica_1991:86", "DECRETO:2591:1991", "T-760/08", "SU-061/23",
    ]);
  });
});
