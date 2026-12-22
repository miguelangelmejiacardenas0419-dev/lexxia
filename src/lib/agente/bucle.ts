import Anthropic from "@anthropic-ai/sdk";
import { verificarTexto } from "../corpus/verificador";
import type { Sql } from "../db";
import { textoDelAnalisis, type Analisis } from "./analisis";
import { usoVacio, type Uso } from "./costos";
import { marca, sinMarcas, type Cita, type Evento, type Respuesta } from "./eventos";
import type { Contexto, herramientasPara } from "./herramientas";

type Mensaje = Anthropic.Beta.BetaMessageParam;
type Bloque = Anthropic.Beta.BetaContentBlock;

const MAX_PASOS = 16;
/** Texto breve antes de una herramienta («voy a buscar…»): es narración, no respuesta. */
const NARRACION = 400;

export class ErrorAgente extends Error {}

export type Entrada = {
  cliente: Anthropic;
  modelo: string;
  sistema: string;
  historial: Mensaje[];
  nuevo: string;
  esfuerzo: "medium" | "high";
  herramientas: ReturnType<typeof herramientasPara>;
  contexto: Contexto;
  sql: Sql;
  emitir: (e: Evento) => void;
  senal?: AbortSignal;
  exigeAnalisis?: boolean;
};
export type Salida = { respuesta: Respuesta; mensajes: Mensaje[]; uso: Uso; analisis?: Analisis };

/** Tras un relevo por rechazo, lo que quedó a medias del primer modelo no se puede reenviar. */
export function limpiarRelevo(contenido: Bloque[]): Bloque[] {
  const corte = contenido.findLastIndex((b) => b.type === "fallback");
  if (corte < 0) return contenido;
  const pares = new Set(contenido.flatMap((b) => ("tool_use_id" in b ? [b.tool_use_id as string] : [])));
  return contenido.filter((b, i) => i >= corte || b.type === "text" || b.type === "fallback" || (b.type === "server_tool_use" ? pares.has(b.id) : "tool_use_id" in b));
}

export async function ejecutarAgente(e: Entrada): Promise<Salida> {
  const { contexto, emitir } = e;
  const { fuentes } = contexto;
  const mensajes: Mensaje[] = [{ role: "user", content: e.nuevo }];
  const uso = usoVacio();
  let texto = "", citas: Cita[] = [], incompleta = false, corregido = false, reintentos = 0;
  let analisis: Analisis | undefined;
  contexto.alAnalizar = (a) => (analisis = a);

  const limpiar = (motivo: "narracion" | "correccion") => {
    texto = "";
    citas = [];
    emitir({ t: "limpiar", motivo });
  };
  const anotar = (c: Cita) => {
    const previa = citas.findIndex((x) => x.fuente === c.fuente && x.pasaje === c.pasaje);
    const n = previa >= 0 ? previa : citas.push(c) - 1;
    if (previa < 0) emitir({ t: "cita", cita: c });
    // La marca va antes del salto de línea para no romper el Markdown.
    const cola = /\s*$/.exec(texto)![0];
    const cuerpo = texto.slice(0, texto.length - cola.length);
    if (cuerpo.endsWith(marca(n))) return;
    texto = cuerpo + marca(n) + cola;
    emitir({ t: "texto", d: marca(n) });
  };

  for (let paso = 0; paso < MAX_PASOS; paso++) {
    const ultimo = paso === MAX_PASOS - 1;
    const flujo = e.cliente.beta.messages.stream(
      {
        model: e.modelo,
        max_tokens: 64_000,
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
        output_config: { effort: e.esfuerzo },
        cache_control: { type: "ephemeral" },
        system: [{ type: "text", text: e.sistema, cache_control: { type: "ephemeral" } }],
        tools: e.herramientas.definiciones,
        ...(ultimo && !e.exigeAnalisis ? { tool_choice: { type: "none" as const } } : {}),
        messages: [...e.historial, ...mensajes],
      },
      { signal: e.senal },
    );

    let pendientes: Cita[] = [];
    for await (const ev of flujo) {
      if (ev.type === "content_block_start") {
        pendientes = [];
        const b = ev.content_block;
        if ((b.type === "tool_use" || b.type === "server_tool_use") && texto && texto.length < NARRACION) limpiar("narracion");
      } else if (ev.type === "content_block_delta") {
        if (ev.delta.type === "text_delta") {
          texto += ev.delta.text;
          emitir({ t: "texto", d: ev.delta.text });
        } else if (ev.delta.type === "citations_delta") {
          const c = ev.delta.citation;
          if (c.type === "search_result_location" && fuentes.obtener(c.source)) pendientes.push({ fuente: c.source, pasaje: c.cited_text });
          if (c.type === "web_search_result_location") {
            const f = fuentes.registrar({ tipo: "web", clave: c.url, titulo: c.title ?? c.url, url: c.url, bloques: [c.cited_text], nota: null });
            pendientes.push({ fuente: f.etiqueta, pasaje: c.cited_text });
          }
        }
      } else if (ev.type === "content_block_stop") {
        pendientes.forEach(anotar);
        pendientes = [];
        const b = flujo.currentMessage?.content[ev.index];
        if (b?.type === "server_tool_use" && b.name === "web_search") emitir({ t: "paso", texto: `Buscando en sitios oficiales: ${(b.input as { query?: string }).query ?? ""}` });
      }
    }

    const m = await flujo.finalMessage();
    uso.entrada += m.usage.input_tokens;
    uso.salida += m.usage.output_tokens;
    uso.cacheLectura += m.usage.cache_read_input_tokens ?? 0;
    uso.cacheEscritura += m.usage.cache_creation_input_tokens ?? 0;
    uso.busquedas += m.usage.server_tool_use?.web_search_requests ?? 0;

    if (m.stop_reason === "refusal") throw new ErrorAgente("El modelo declinó responder a esta solicitud. Reformúlala o divídela en preguntas más concretas.");
    if (m.stop_reason === "schema_enforcement_failed") {
      if (reintentos++ < 2) continue;
      throw new ErrorAgente("No se pudo completar el análisis con el formato requerido. Inténtalo de nuevo.");
    }
    if (m.stop_reason === "model_context_window_exceeded") throw new ErrorAgente("La conversación es demasiado larga. Abre una nueva para continuar.");

    mensajes.push({ role: "assistant", content: limpiarRelevo(m.content) as Anthropic.Beta.BetaContentBlockParam[] });
    if (m.stop_reason === "pause_turn") continue;

    if (m.stop_reason === "tool_use") {
      const usos = m.content.filter((b) => b.type === "tool_use");
      for (const u of usos) emitir({ t: "paso", texto: e.herramientas.paso(u.name, u.input) });
      const resultados = await Promise.all(usos.map((u) => e.herramientas.ejecutar(u.name, u.input, contexto)));
      mensajes.push({
        role: "user",
        content: usos.map((u, i) => ({ type: "tool_result", tool_use_id: u.id, content: resultados[i].contenido, ...(resultados[i].error ? { is_error: true } : {}) })),
      });
      if (analisis) break;
      continue;
    }

    if (m.stop_reason === "max_tokens") {
      incompleta = true;
      break;
    }
    if (e.exigeAnalisis) {
      if (corregido) throw new ErrorAgente("El agente no entregó el análisis en el formato requerido. Inténtalo de nuevo.");
      corregido = true;
      limpiar("narracion");
      mensajes.push({ role: "user", content: "[Sistema LexIA] Entrega el análisis con la herramienta registrar_analisis." });
      continue;
    }

    // Barrera final: lo que no resiste la comprobación vuelve una vez al agente, con el motivo.
    const v = await verificarTexto(e.sql, sinMarcas(texto), fuentes.paraVerificar());
    const malas = v.citas.filter((c) => c.estado === "no_encontrada" || c.estado === "articulo_dudoso");
    const falsas = v.literales.filter((l) => !l.encontrada);
    if ((malas.length || falsas.length) && !corregido && !ultimo) {
      corregido = true;
      emitir({ t: "paso", texto: `Corrigiendo ${malas.length + falsas.length} ${malas.length + falsas.length === 1 ? "cita que no se pudo comprobar" : "citas que no se pudieron comprobar"}` });
      limpiar("correccion");
      mensajes.push({
        role: "user",
        content: `[Verificador automático de LexIA] Tu respuesta contiene referencias que no superan la comprobación:\n${[
          ...malas.map((c) => `- ${c.texto}: ${c.detalle}`),
          ...falsas.map((l) => `- Texto entre comillas que no aparece en ninguna fuente: «${l.texto.slice(0, 160)}»`),
        ].join("\n")}\nComprueba cada una con las herramientas y entrega la respuesta completa corregida. Retira lo que no puedas respaldar y no menciones esta revisión.`,
      });
      continue;
    }
    return { respuesta: { texto, citas, verificacion: v, incompleta }, mensajes, uso };
  }

  if (e.exigeAnalisis && !analisis) throw new ErrorAgente("El análisis no se completó. Inténtalo de nuevo.");
  const base = analisis ? textoDelAnalisis(analisis) : sinMarcas(texto);
  const verificacion = await verificarTexto(e.sql, base, fuentes.paraVerificar());
  return { respuesta: { texto: analisis ? "" : texto, citas, verificacion, incompleta: incompleta || (!analisis && !texto) }, mensajes, uso, analisis };
}
