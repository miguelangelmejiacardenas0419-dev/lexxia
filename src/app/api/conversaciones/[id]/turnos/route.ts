import { z } from "zod";
import { ejecutarTurno, mensajeDeError } from "@/lib/agente/turno";
import type { Evento } from "@/lib/agente/eventos";
import { conFirma } from "@/lib/db";
import { TIPOS_DOCUMENTO } from "@/lib/estados";
import { sesionApi } from "@/lib/sesion";

export const maxDuration = 800;
const Cuerpo = z.object({ pregunta: z.string().trim().min(1).max(12_000) });

/** Turnos en marcha en este proceso, para poder detenerlos. Con varias instancias haría falta un canal compartido. */
const global_ = globalThis as unknown as { lexiaEnCurso?: Map<string, AbortController> };
const enCurso = (global_.lexiaEnCurso ??= new Map());

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const s = await sesionApi(req);
  if (s instanceof Response) return s;
  const { id } = await params;
  const p = Cuerpo.safeParse(await req.json().catch(() => null));
  if (!p.success || !z.uuid().safeParse(id).success) return Response.json({ mensaje: "Escribe una pregunta de hasta 12.000 caracteres." }, { status: 400 });

  // En redacción, el agente recibe el tipo de documento y, si alguien lo editó a mano, la versión vigente.
  const contexto = await conFirma(s.ambito, async (sql) => {
    const [b] = await sql<{ tipo: string; titulo: string; version: number; contenido: string; origen: string | null }>(
      `select b.tipo,b.titulo,b.version,b.contenido,v.origen from borradores b left join borrador_versiones v on v.borrador_id=b.id and v.version=b.version where b.conversacion_id=$1`, [id]);
    if (!b) return undefined;
    if (!b.version) return `Documento solicitado: ${TIPOS_DOCUMENTO.find((t) => t.id === b.tipo)?.guia ?? b.titulo}\nTítulo de trabajo: ${b.titulo}.`;
    return b.origen === "persona" ? `El abogado editó el documento a mano. Parte de esta versión y conserva sus cambios:\n\n<documento>\n${b.contenido}\n</documento>` : undefined;
  });

  const control = new AbortController();
  const codificador = new TextEncoder();
  let abierto = true;
  const flujo = new ReadableStream({
    start(c) {
      const emitir = (e: Evento) => {
        if (abierto) try { c.enqueue(codificador.encode(`${JSON.stringify(e)}\n`)); } catch { abierto = false; }
      };
      // Si el abogado cierra la página, el turno termina igual y lo encuentra guardado al volver.
      void (async () => {
        try {
          await ejecutarTurno(s.ambito, { conversacionId: id, pregunta: p.data.pregunta, contexto }, (e) => {
            if (e.t === "inicio") enCurso.set(id, control);
            emitir(e);
          }, control.signal);
        } catch (e) {
          emitir({ t: "error", mensaje: control.signal.aborted ? "Detuviste la respuesta. No se descontó de tu plan." : mensajeDeError(e) });
        } finally {
          if (enCurso.get(id) === control) enCurso.delete(id);
          if (abierto) try { c.close(); } catch { /* ya cerrado */ }
        }
      })();
    },
    cancel() { abierto = false; },
  });
  return new Response(flujo, { headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store, no-transform", "X-Accel-Buffering": "no" } });
}

export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const s = await sesionApi(req);
  if (s instanceof Response) return s;
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) return new Response(null, { status: 404 });
  const visible = await conFirma(s.ambito, (sql) => sql("select 1 from conversaciones where id=$1", [id]));
  if (visible.length) enCurso.get(id)?.abort();
  return new Response(null, { status: 204 });
}
