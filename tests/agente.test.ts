import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Evento } from "@/lib/agente/eventos";
import { sinMarcas } from "@/lib/agente/eventos";
import { ejecutarTurno } from "@/lib/agente/turno";
import { conFirma, pool, type Ambito } from "@/lib/db";
import { crearFirma, limpiarFirmas } from "./base";
import { iniciarSimulador, ultimoResultado, type Guion, type Peticion } from "./claude-simulado";

let sim: Awaited<ReturnType<typeof iniciarSimulador>>, a: Ambito;
let guion: Guion = () => ({ trozos: [], fin: "end_turn" });
const texto = (t: string, cita?: { fuente: string; pasaje: string }) => ({ tipo: "texto" as const, texto: t, cita });
const usar = (nombre: string, entrada: object) => ({ tipo: "usar" as const, nombre, entrada });
const CGP = { tipo: "LEY", numero: "1564", anio: 2012, articulo: null };

beforeAll(async () => {
  sim = await iniciarSimulador((p, n) => guion(p, n));
  process.env.ANTHROPIC_BASE_URL = sim.url;
  process.env.ANTHROPIC_API_KEY = "clave-de-prueba";
  a = await crearFirma("Firma del agente");
});
beforeEach(() => void sim.peticiones.splice(0));
afterAll(async () => {
  await sim.cerrar();
  await limpiarFirmas();
  await pool.end();
});

async function conversar(tipo = "consulta", casoId: string | null = null) {
  const [c] = await conFirma(a, (sql) => sql<{ id: string }>("insert into conversaciones (firma_id,tipo,caso_id,titulo,busqueda_web,creado_por) values (firma_actual(),$1,$2,'x',false,$3) returning id", [tipo, casoId, a.usuarioId]));
  return c.id;
}
async function preguntar(conversacionId: string, pregunta = "¿Está vigente el CGP?") {
  const ev: Evento[] = [];
  await ejecutarTurno(a, { conversacionId, pregunta }, (e) => ev.push(e));
  const fin = ev.find((e) => e.t === "fin");
  if (fin?.t !== "fin") throw new Error("sin evento final");
  return { ev, fin, respuesta: fin.respuesta };
}
const usadas = () => conFirma(a, async (sql) => (await sql<{ n: number }>("select count(*) n from uso"))[0].n);

describe("turno del agente", () => {
  it("consulta, cita la fuente y guarda la respuesta comprobada", async () => {
    guion = (p, n) => {
      if (n === 0) return { trozos: [{ tipo: "pensar" }, texto("Voy a comprobarlo."), usar("consultar_norma", CGP)], fin: "tool_use" };
      expect(ultimoResultado(p)).toContain('"source":"F1"');
      return { trozos: [texto("La Ley 1564 de 2012 está vigente.", { fuente: "F1", pasaje: "Vigencia según el registro oficial: Vigente" }), texto("\n\nRevise sus reformas.")], fin: "end_turn" };
    };
    const id = await conversar();
    const { ev, fin, respuesta } = await preguntar(id);
    expect(respuesta.texto).toBe("La Ley 1564 de 2012 está vigente.⟦0⟧\n\nRevise sus reformas.");
    expect(respuesta.citas).toEqual([{ fuente: "F1", pasaje: "Vigencia según el registro oficial: Vigente" }]);
    expect(respuesta.verificacion.citas[0]).toMatchObject({ estado: "respaldada", fuente: "F1" });
    expect(fin.fuentes[0].url).toMatch(/^https:/);
    expect(ev).toContainEqual({ t: "limpiar", motivo: "narracion" });
    const [t] = await conFirma(a, (sql) => sql<{ estado: string; api: unknown[] }>("select estado, api from turnos where conversacion_id=$1", [id]));
    expect(t.estado).toBe("completo");
    expect(t.api).toHaveLength(4);
  });

  it("el segundo turno reenvía el historial sin alterarlo", async () => {
    guion = () => ({ trozos: [{ tipo: "pensar" }, texto("Entendido.")], fin: "end_turn" });
    const id = await conversar();
    await preguntar(id, "Primera");
    await preguntar(id, "Segunda");
    const [p1, p2] = sim.peticiones;
    expect(p2.messages.slice(0, 1)).toEqual(p1.messages);
    expect(p2.messages[1].content).toEqual([{ type: "thinking", thinking: "", signature: "firma-simulada" }, expect.objectContaining({ type: "text", text: "Entendido." })]);
    expect([p2.system, p2.tools]).toEqual([p1.system, p1.tools]);
  });

  it("devuelve al modelo una sentencia inexistente y entrega la versión corregida", async () => {
    guion = (p, n) => {
      if (n === 0) return { trozos: [texto("Así lo dijo la Corte en la Sentencia T-9999 de 2015.")], fin: "end_turn" };
      expect(ultimoResultado(p)).toContain("T-9999");
      return { trozos: [texto("No encontré jurisprudencia que lo respalde.")], fin: "end_turn" };
    };
    const { ev, respuesta } = await preguntar(await conversar());
    expect(respuesta.texto).toBe("No encontré jurisprudencia que lo respalde.");
    expect(ev).toContainEqual({ t: "limpiar", motivo: "correccion" });
  });

  it("si el modelo insiste en la cita falsa, el abogado la recibe marcada", async () => {
    guion = () => ({ trozos: [texto("Sentencia T-9999 de 2015.")], fin: "end_turn" });
    const { respuesta } = await preguntar(await conversar());
    expect(sim.peticiones).toHaveLength(2);
    expect(respuesta.verificacion.citas[0].estado).toBe("no_encontrada");
  });

  it("detecta un entrecomillado que no está en ninguna fuente", async () => {
    guion = (_p, n) =>
      n === 0 ? { trozos: [usar("consultar_norma", CGP)], fin: "tool_use" } : { trozos: [texto("La ley dice: «todo proceso deberá terminar siempre en un plazo máximo de noventa días hábiles».")], fin: "end_turn" };
    const { respuesta } = await preguntar(await conversar());
    expect(respuesta.verificacion.literales).toEqual([expect.objectContaining({ encontrada: false })]);
  });

  it("descarta una cita que apunta a una fuente que nunca se consultó", async () => {
    guion = () => ({ trozos: [texto("Texto.", { fuente: "F7", pasaje: "inventado" })], fin: "end_turn" });
    const { respuesta } = await preguntar(await conversar());
    expect(respuesta).toMatchObject({ texto: "Texto.", citas: [] });
  });

  it("un rechazo o un fallo no consume cuota ni deja bloqueada la conversación", async () => {
    const id = await conversar(), antes = await usadas();
    guion = () => ({ trozos: [], fin: "refusal" });
    await expect(preguntar(id)).rejects.toThrow(/declinó/);
    expect(await usadas()).toBe(antes);
    guion = () => ({ trozos: [texto("Listo.")], fin: "end_turn" });
    expect((await preguntar(id)).respuesta.texto).toBe("Listo.");
  });

  it("no admite dos respuestas a la vez en la misma conversación", async () => {
    let soltar = () => {};
    const enCurso = new Promise<void>((llego) => {
      guion = async () => {
        llego();
        await new Promise<void>((r) => (soltar = r));
        return { trozos: [texto("Uno.")], fin: "end_turn" };
      };
    });
    const id = await conversar();
    const primera = preguntar(id);
    await enCurso;
    await expect(preguntar(id)).rejects.toThrow(/en curso/);
    soltar();
    expect((await primera).respuesta.texto).toBe("Uno.");
  });

  it("limita los trabajos simultáneos por persona", async () => {
    guion = () => ({ trozos: [texto("Sí.")], fin: "end_turn" });
    const ids = await Promise.all([1, 2, 3].map(() => conversar())), otra = await conversar();
    await conFirma(a, (sql) => sql("update conversaciones set ocupada_hasta = now() + interval '1 minute' where id = any($1)", [ids]));
    await expect(preguntar(otra)).rejects.toThrow(/3 trabajos en curso/);
    await conFirma(a, (sql) => sql("update conversaciones set ocupada_hasta = null where id = any($1)", [ids]));
  });

  it("respeta el límite del plan y el fin de la prueba", async () => {
    guion = () => ({ trozos: [texto("Sí.")], fin: "end_turn" });
    const id = await conversar();
    const [{ prueba_hasta }] = await conFirma(a, (sql) => sql<{ prueba_hasta: Date }>("select prueba_hasta from firma_config"));
    await conFirma(a, (sql) => sql("update firma_config set prueba_hasta = now() - interval '1 day'"));
    await expect(preguntar(id)).rejects.toThrow(/prueba terminó/);
    await conFirma(a, (sql) => sql("update firma_config set prueba_hasta = $1", [prueba_hasta]));
    await conFirma(a, (sql) => sql("insert into uso (firma_id,tipo,modelo) select firma_actual(),'consulta','relleno' from generate_series(1,25)"));
    await expect(preguntar(id)).rejects.toThrow(/usó las 25/);
    await conFirma(a, (sql) => sql("update firma_config set plan='firma'"));
    await preguntar(id);
  });
});

describe("análisis y redacción", () => {
  const punto = (fuentes: string[]) => ({ titulo: "Vigencia", desarrollo: "La Ley 1564 de 2012 rige el proceso.", fuentes });
  const analisis = (fuentes: string[]) => ({ resumen: "Resumen", problemas: ["¿Procede?"], a_favor: [punto(fuentes)], en_contra: [], riesgos: [], terminos: [], vacios: [], estrategia: ["Demandar"] });

  it("rechaza un argumento sin fuente real y acepta el corregido", async () => {
    const [caso] = await conFirma(a, (sql) => sql<{ id: string }>("insert into casos (firma_id,titulo,area) values (firma_actual(),'Caso','Civil') returning id"));
    guion = (p: Peticion, n) => {
      if (n === 0) return { trozos: [usar("ver_expediente", {}), usar("consultar_norma", CGP)], fin: "tool_use" };
      if (n === 1) return { trozos: [usar("registrar_analisis", analisis(["F9"]))], fin: "tool_use" };
      if (n === 2) expect(ultimoResultado(p)).toContain("F9 no corresponde a ninguna fuente");
      return { trozos: [usar("registrar_analisis", analisis(["F2"]))], fin: "tool_use" };
    };
    const { fin } = await preguntar(await conversar("analisis", caso.id), "Analiza");
    expect(fin.destino).toBe(`/app/casos/${caso.id}?vista=analisis`);
    const [r] = await conFirma(a, (sql) => sql<{ resultado: { a_favor: { fuentes: string[] }[] } }>("select resultado from analisis where caso_id=$1", [caso.id]));
    expect(r.resultado.a_favor[0].fuentes).toEqual(["F2"]);
  });

  it("guarda el borrador, su versión y retira la aprobación al regenerarlo", async () => {
    guion = () => ({ trozos: [texto("# Derecho de petición\n\n[COMPLETAR: nombre]")], fin: "end_turn" });
    const id = await conversar("redaccion");
    const [b] = await conFirma(a, (sql) => sql<{ id: string }>("insert into borradores (firma_id,conversacion_id,tipo,titulo,estado,version) values (firma_actual(),$1,'peticion','P','aprobado',0) returning id", [id]));
    await preguntar(id, "Redacta");
    const [d] = await conFirma(a, (sql) => sql("select contenido,version,estado from borradores where id=$1", [b.id]));
    expect(d).toEqual({ contenido: "# Derecho de petición\n\n[COMPLETAR: nombre]", version: 1, estado: "borrador" });
    expect(sinMarcas("a⟦0⟧b")).toBe("ab");
  });
});
