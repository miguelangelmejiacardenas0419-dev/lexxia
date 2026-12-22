"use client";
import type { Evento } from "@/lib/agente/eventos";

/** Envía la pregunta y entrega cada evento a medida que llega. */
export async function transmitir(conversacionId: string, pregunta: string, alEvento: (e: Evento) => void) {
  let ultimo: Evento["t"] | undefined;
  const avisar = (e: Evento) => { ultimo = e.t; alEvento(e); };
  try {
    const r = await fetch(`/api/conversaciones/${conversacionId}/turnos`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ pregunta }) });
    if (!r.ok || !r.body) return avisar({ t: "error", mensaje: (await r.json().catch(() => null))?.mensaje ?? "El servidor no respondió. Inténtalo de nuevo." });
    const lector = r.body.pipeThrough(new TextDecoderStream()).getReader();
    let resto = "";
    for (;;) {
      const { value, done } = await lector.read();
      if (done) break;
      const lineas = (resto + value).split("\n");
      resto = lineas.pop()!;
      for (const l of lineas) if (l) avisar(JSON.parse(l) as Evento);
    }
  } catch {
    /* el corte se informa abajo */
  }
  if (ultimo !== "fin" && ultimo !== "error") alEvento({ t: "error", mensaje: "Se cortó la conexión. LexIA sigue trabajando: recarga la página en un momento para ver el resultado." });
}
export const detener = (conversacionId: string) => fetch(`/api/conversaciones/${conversacionId}/turnos`, { method: "DELETE" });
