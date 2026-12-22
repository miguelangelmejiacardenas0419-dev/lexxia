/**
 * `npm run dev:simulado`: recorre la interfaz sin clave de API. Arranca un servidor local que imita a
 * Claude y la aplicación apuntando a él. Las herramientas consultan las fuentes reales, pero el
 * razonamiento es texto fijo: NO son respuestas de Claude.
 */
import { spawn } from "node:child_process";
import { iniciarSimulador, type Paso, type Peticion, type Trozo } from "./claude-simulado";

type Fuente = { type: string; source: string; title: string; content: { text: string }[] };
const fuentes = (p: Peticion) =>
  p.messages.flatMap((m) => (Array.isArray(m.content) ? (m.content as { type: string; content?: unknown }[]) : []))
    .flatMap((b) => (b.type === "tool_result" && Array.isArray(b.content) ? (b.content as Fuente[]) : [])).filter((b) => b.type === "search_result");
const usar = (nombre: string, entrada: object): Trozo => ({ tipo: "usar", nombre, entrada });
const texto = (t: string, f?: Fuente, i = 1): Trozo => ({ tipo: "texto", texto: t, ...(f ? { cita: { fuente: f.source, pasaje: (f.content[i] ?? f.content[0]).text } } : {}) });
const llamar = (...trozos: Trozo[]): Paso => ({ trozos: [{ tipo: "pensar" }, ...trozos], fin: "tool_use" });
const decir = (...trozos: Trozo[]): Paso => ({ trozos, fin: "end_turn" });

const s = await iniciarSimulador((p) => {
  const inicio = p.messages.findLastIndex((m) => m.role === "user" && typeof m.content === "string" && !m.content.startsWith("["));
  const ronda = p.messages.slice(inicio).filter((m) => m.role === "assistant").length;
  const tools = p.tools.map((t) => t.name), f = fuentes(p);
  const de = (t: string) => f.findLast((x) => x.title.includes(t)) ?? f[0];
  const decreto = usar("consultar_norma", { tipo: "DECRETO", numero: "2591", anio: 1991, articulo: null });
  if (tools.includes("registrar_analisis")) {
    if (ronda === 0) return llamar(usar("ver_expediente", {}), decreto, usar("leer_sentencia", { sentencia: "SU-070/13", consulta: "estabilidad laboral reforzada embarazo despido" }));
    if (ronda === 1) return llamar(usar("buscar_en_expediente", { consulta: "despido embarazo carta terminación" }));
    const [exp, su] = [de("Ficha").source, de("SU-070").source];
    return llamar(usar("registrar_analisis", {
      resumen: "[Respuesta simulada] La trabajadora fue despedida en embarazo. La Sentencia SU-070 de 2013 sostiene la protección, y la tutela es viable si se acredita el perjuicio al mínimo vital.",
      problemas: ["¿Es ineficaz el despido sin autorización del inspector de trabajo?", "¿Procede la tutela aunque exista la vía ordinaria laboral?"],
      a_favor: [{ titulo: "Estabilidad laboral reforzada", desarrollo: "La Sentencia SU-070 de 2013 unificó las reglas de protección a la maternidad según el tipo de contrato.", fuentes: [su, exp] }],
      en_contra: [{ titulo: "Desconocimiento del embarazo", desarrollo: "La empresa dirá que no fue notificada antes del despido.", fuentes: [exp] }],
      riesgos: [{ titulo: "Falta la prueba de notificación", nivel: "alto", desarrollo: "El expediente no contiene la comunicación del embarazo al empleador.", mitigacion: "Buscar correos, incapacidades o testigos que demuestren el conocimiento.", fuentes: [exp] }, { titulo: "Inmediatez", nivel: "medio", desarrollo: "Conviene presentar la tutela pronto.", mitigacion: "Radicar esta semana.", fuentes: [] }],
      terminos: [{ asunto: "Tutela", plazo: "Sin caducidad; exige inmediatez", estado: "Falta la fecha exacta del despido", fuentes: [de("2591").source] }],
      vacios: ["Fecha y forma en que se comunicó el embarazo", "Contrato de trabajo"],
      estrategia: ["Reunir la prueba de la notificación", "Presentar acción de tutela con medida provisional", "Preparar la demanda ordinaria como vía subsidiaria"],
    }));
  }
  if (tools.includes("ver_expediente") && ronda === 0) return llamar(usar("ver_expediente", {}), decreto, usar("leer_sentencia", { sentencia: "SU-070/13", consulta: "estabilidad laboral reforzada embarazo despido" }));
  if (ronda === 0) return llamar(texto("Voy a revisar la jurisprudencia."), decreto, usar("buscar_jurisprudencia", { consulta: "estabilidad laboral reforzada embarazo", desde: null, hasta: null }), usar("leer_sentencia", { sentencia: "SU-070/13", consulta: "estabilidad laboral reforzada embarazo despido" }));
  if (p.system[0].text.includes("redacción de un documento"))
    return decir(texto(`# Acción de tutela

Señor
**JUEZ MUNICIPAL (REPARTO)**
[COMPLETAR: ciudad]

**Accionante:** [COMPLETAR: nombre completo]

## Hechos

1. La accionante trabajó para la accionada con contrato a término fijo.
2. Fue despedida durante su embarazo, sin autorización del inspector de trabajo.

## Fundamentos de derecho

La acción procede según el Decreto 2591 de 1991. La Sentencia SU-070 de 2013 unificó la protección de la mujer embarazada. Sobre el pago de prestaciones puede verse la Sentencia SL1360-2018 de la Corte Suprema.

## Pretensiones

1. Amparar los derechos al mínimo vital y a la estabilidad laboral reforzada.
2. Ordenar el reintegro.

*Texto de un simulador de pruebas.*`));
  return decir(texto("**Respuesta simulada para probar la interfaz.** La mujer despedida en embarazo cuenta con estabilidad laboral reforzada, según la Sentencia SU-070 de 2013.", de("SU-070"), 3),
    texto("\n\n## Vía procesal\n\nLa tutela se rige por el Decreto 2591 de 1991", de("2591"), 0), texto(", y exige acreditar subsidiariedad e inmediatez.\n\n- Compruebe si la Ley 640 de 2001 sigue siendo aplicable: fue derogada.\n- La Corte Suprema trató un caso parecido en la Sentencia SL1360-2018.\n\n"), texto("Falta confirmar la fecha en que el empleador conoció el embarazo."));
}, Number(process.env.PUERTO ?? 8788), 15);
console.log(`Simulador de pruebas en ${s.url}`);
if (process.argv.includes("--con-app"))
  spawn(process.execPath, ["node_modules/next/dist/bin/next", "dev"], { stdio: "inherit", env: { ...process.env, ANTHROPIC_BASE_URL: s.url, ANTHROPIC_API_KEY: "simulada" } }).on("exit", (c) => process.exit(c ?? 0));
