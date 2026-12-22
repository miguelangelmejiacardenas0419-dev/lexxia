/**
 * Servidor local que imita el formato de transmisión de la API de Claude, solo para pruebas.
 * Devuelve lo que dicte el guion: no hay ningún modelo detrás y la aplicación nunca lo usa por su cuenta.
 */
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";

export type Trozo =
  | { tipo: "texto"; texto: string; cita?: { fuente: string; pasaje: string } }
  | { tipo: "pensar" }
  | { tipo: "usar"; nombre: string; entrada: object };
export type Peticion = { messages: { role: string; content: unknown }[]; tools: { name?: string }[]; system: { text: string }[]; [k: string]: unknown };
export type Paso = { trozos: Trozo[]; fin: string };
export type Guion = (p: Peticion, n: number) => Paso | Promise<Paso>;

/** Todo el texto que devolvieron las herramientas en la última ronda. */
export const ultimoResultado = (p: Peticion) => JSON.stringify(p.messages.at(-1)?.content ?? "");

export async function iniciarSimulador(guion: Guion, puerto = 0, pausaMs = 0) {
  const peticiones: Peticion[] = [];
  const servidor = createServer(async (req, res) => {
    let cuerpo = "";
    for await (const c of req) cuerpo += c;
    if (!req.url?.startsWith("/v1/messages")) return void res.writeHead(404).end();
    const p = JSON.parse(cuerpo) as Peticion;
    peticiones.push(p);
    let paso: Paso;
    try {
      paso = await guion(p, peticiones.length - 1);
    } catch (e) {
      return void res.writeHead(400, { "content-type": "application/json" }).end(JSON.stringify({ type: "error", error: { type: "invalid_request_error", message: String(e) } }));
    }
    res.writeHead(200, { "content-type": "text/event-stream" });
    const enviar = async (type: string, datos: object) => {
      res.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...datos })}\n\n`);
      if (pausaMs && type === "content_block_delta") await new Promise((r) => setTimeout(r, pausaMs));
    };
    const uso = { input_tokens: 100, output_tokens: 1, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 };
    await enviar("message_start", { message: { id: `msg_sim_${peticiones.length}`, type: "message", role: "assistant", model: p.model, content: [], stop_reason: null, stop_sequence: null, usage: uso } });
    for (const [index, t] of paso.trozos.entries()) {
      if (t.tipo === "texto") {
        await enviar("content_block_start", { index, content_block: { type: "text", text: "", ...(t.cita ? { citations: [] } : {}) } });
        for (const text of t.texto.match(/[\s\S]{1,24}/g) ?? []) await enviar("content_block_delta", { index, delta: { type: "text_delta", text } });
        if (t.cita)
          await enviar("content_block_delta", {
            index,
            delta: { type: "citations_delta", citation: { type: "search_result_location", source: t.cita.fuente, title: t.cita.fuente, cited_text: t.cita.pasaje, search_result_index: 0, start_block_index: 0, end_block_index: 1 } },
          });
      } else if (t.tipo === "pensar") {
        await enviar("content_block_start", { index, content_block: { type: "thinking", thinking: "", signature: "" } });
        await enviar("content_block_delta", { index, delta: { type: "signature_delta", signature: "firma-simulada" } });
      } else {
        await enviar("content_block_start", { index, content_block: { type: "tool_use", id: `toolu_${peticiones.length}_${index}`, name: t.nombre, input: {} } });
        await enviar("content_block_delta", { index, delta: { type: "input_json_delta", partial_json: JSON.stringify(t.entrada) } });
      }
      await enviar("content_block_stop", { index });
    }
    await enviar("message_delta", { delta: { stop_reason: paso.fin, stop_sequence: null }, usage: { ...uso, output_tokens: 50 } });
    await enviar("message_stop", {});
    res.end();
  });
  await new Promise<void>((r) => servidor.listen(puerto, "127.0.0.1", r));
  return { url: `http://127.0.0.1:${(servidor.address() as AddressInfo).port}`, peticiones, cerrar: () => new Promise((r) => servidor.close(r)) };
}
