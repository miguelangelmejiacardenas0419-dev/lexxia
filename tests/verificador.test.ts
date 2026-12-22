import pg from "pg";
import { afterAll, describe, expect, it } from "vitest";
import { verificarTexto } from "@/lib/corpus/verificador";
import type { Sql } from "@/lib/db";

// Contra los registros oficiales cargados con `npm run ingesta:registros`.
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
const sql: Sql = async (t, v) => (await pool.query(t, v)).rows as never;
afterAll(() => pool.end());

const estado = async (t: string, f?: Parameters<typeof verificarTexto>[2]) => (await verificarTexto(sql, t, f)).citas.map((c) => c.estado);

describe("verificador de citas", () => {
  it.each([
    ["Sentencia T-760 de 2008", "existe"],
    ["Ley 1564 de 2012", "existe"],
    ["Decreto 2591 de 1991", "existe"],
    ["artículo 86 de la Constitución Política", "existe"],
    ["artículo 2033 del Código de Comercio", "existe"],
    ["artículo 14 de la Ley 1755 de 2015", "existe"],
    ["Ley 640 de 2001", "no_vigente"],
    ["Sentencia T-9999 de 2015", "no_encontrada"],
    ["Ley 9876 de 2014", "no_encontrada"],
    ["artículo 900 de la Ley 1564 de 2012", "articulo_dudoso"],
    ["artículo 500 de la Constitución Política", "articulo_dudoso"],
    ["Sentencia SL1360-2018", "sin_cobertura"],
    ["Resolución 99999 de 2019", "sin_cobertura"],
  ])("%s → %s", async (t, e) => expect(await estado(t)).toEqual([e]));

  it("marca como consultada solo lo que se leyó", async () => {
    const f = [{ etiqueta: "F1", clave: "T-760/08", textos: ["La salud es un derecho fundamental. Véase la sentencia T-859 de 2003."], completa: true }];
    expect(await estado("La T-760 de 2008, la T-859 de 2003 y la T-025 de 2004", f)).toEqual(["consultada", "respaldada", "existe"]);
  });

  it("una norma derogada sigue avisando aunque una fuente la mencione", async () => {
    const f = [{ etiqueta: "F1", clave: "T-1/10", textos: ["conforme a la Ley 640 de 2001"], completa: true }];
    expect(await estado("Ley 640 de 2001", f)).toEqual(["no_vigente"]);
  });

  it("trata el nombre y el número de un código como la misma norma", async () => {
    const r = await verificarTexto(sql, "El artículo 82 del CGP y el artículo 82 de la Ley 1564 de 2012");
    expect(r.citas).toHaveLength(1);
  });

  it("detecta una cita textual que no está en las fuentes", async () => {
    const f = [{ etiqueta: "F1", clave: "x", textos: ["El derecho fundamental a la salud es autónomo e irrenunciable en lo individual y en lo colectivo."], completa: true }];
    const r = await verificarTexto(sql, "Dice: «El derecho fundamental a la salud es autónomo e irrenunciable (…) y en lo colectivo». También: «La salud nunca podrá ser limitada por razones presupuestales de ninguna índole».", f);
    expect(r.literales.map((l) => l.encontrada)).toEqual([true, false]);
  });
});
