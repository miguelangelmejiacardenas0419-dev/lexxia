import "server-only";
import { createHash } from "node:crypto";
import Anthropic from "@anthropic-ai/sdk";
import { verificarTexto } from "../corpus/verificador";
import { conFirma, corpus, type Ambito } from "../db";
import { auditar, estadoPlan } from "../firma";
import { ejecutarAgente, ErrorAgente } from "./bucle";
import { costoUsd } from "./costos";
import { sinMarcas, type Evento, type FuenteVisible } from "./eventos";
import { herramientasPara } from "./herramientas";
import { instrucciones, type Tipo } from "./instrucciones";
import { RegistroFuentes, type Fuente } from "./registro";

type Mensaje = Anthropic.Beta.BetaMessageParam;
const MODELO = process.env.LEXIA_MODEL || "claude-opus-5-6";
const MAX_TURNOS = 40;
const MAX_SIMULTANEAS = 3;

export const agenteDisponible = () => Boolean(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN || process.env.ANTHROPIC_PROFILE);
const global_ = globalThis as unknown as { lexiaClaude?: Anthropic };
const cliente = () => (global_.lexiaClaude ??= new Anthropic({ maxRetries: 3 }));

/** Quita el pensamiento de los turnos previos: solo es válido con las mismas instrucciones y herramientas. */
const sinPensamiento = (ms: Mensaje[]): Mensaje[] =>
  ms.flatMap((m) => {
    if (m.role !== "assistant" || typeof m.content === "string") return [m];
    const content = m.content.filter((b) => b.type !== "thinking" && b.type !== "redacted_thinking");
    return content.length ? [{ ...m, content }] : [];
  });

const visibles = (fs: Fuente[]): FuenteVisible[] => fs.map(({ etiqueta, tipo, titulo, url }) => ({ etiqueta, tipo, titulo, url }));

export type Peticion = { conversacionId: string; pregunta: string; /** Contexto que ve el modelo y no se muestra en el chat. */ contexto?: string };

/** Ejecuta un turno completo: cuota, bloqueo, agente, verificación y persistencia. */
export async function ejecutarTurno(ambito: Ambito, p: Peticion, emitir: (e: Evento) => void, senal?: AbortSignal) {
  if (!agenteDisponible()) throw new ErrorAgente("El asistente no está configurado: falta la clave de la API de Claude en el servidor.");

  const inicio = await conFirma(ambito, async (sql) => {
    const plan = await estadoPlan(sql);
    if (plan.vencido) throw new ErrorAgente("La prueba terminó. Elige un plan en Ajustes para seguir consultando; tus casos y documentos siguen disponibles.");
    if (plan.usadas >= plan.limite) throw new ErrorAgente(`Tu firma usó las ${plan.limite} consultas de este mes. Se renuevan el día 1, o puedes ampliar el plan en Ajustes.`);
    // En fila por firma: sin esto, varias consultas lanzadas a la vez pasarían todas el límite del plan.
    await sql("select pg_advisory_xact_lock(hashtext($1))", [ambito.firmaId]);
    const [{ mias, todas }] = await sql<{ mias: number; todas: number }>("select count(*) filter (where creado_por=usuario_actual()) mias, count(*) todas from conversaciones where ocupada_hasta > now() and id<>$1", [p.conversacionId]);
    if (mias >= MAX_SIMULTANEAS) throw new ErrorAgente(`Ya tienes ${MAX_SIMULTANEAS} trabajos en curso. Espera a que termine uno.`);
    if (plan.usadas + todas >= plan.limite) throw new ErrorAgente("Las consultas que quedan este mes ya están en uso. Espera a que terminen.");
    const [c] = await sql<{ caso_id: string | null; tipo: Tipo; busqueda_web: boolean; huella: string | null }>(
      `update conversaciones set ocupada_hasta = now() + interval '15 minutes' where id=$1 and (ocupada_hasta is null or ocupada_hasta < now()) returning caso_id,tipo,busqueda_web,huella`, [p.conversacionId]);
    if (!c) {
      const existe = await sql("select 1 from conversaciones where id=$1", [p.conversacionId]);
      throw new ErrorAgente(existe.length ? "Ya hay una respuesta en curso en esta conversación. Espera a que termine." : "La conversación no existe.");
    }
    const turnos = await sql<{ api: Mensaje[] }>("select api from turnos where conversacion_id=$1 order by orden", [p.conversacionId]);
    const fuentes = await sql<Fuente>("select etiqueta,tipo,clave,titulo,url,bloques,nota from fuentes where conversacion_id=$1 order by id", [p.conversacionId]);
    return { ...c, turnos, fuentes };
  });

  const liberar = () => conFirma(ambito, (sql) => sql("update conversaciones set ocupada_hasta=null where id=$1", [p.conversacionId]));
  try {
    if (inicio.turnos.length >= MAX_TURNOS) throw new ErrorAgente("Esta conversación ya es muy larga y perdería precisión. Abre una nueva para continuar.");
    const sistema = instrucciones(inicio.tipo);
    const herramientas = herramientasPara(inicio.tipo, Boolean(inicio.caso_id), inicio.busqueda_web);
    const huella = createHash("sha256").update(JSON.stringify([MODELO, sistema, herramientas.definiciones])).digest("hex").slice(0, 24);
    const previos = inicio.turnos.flatMap((t) => t.api);
    const fuentes = new RegistroFuentes(inicio.fuentes);
    const hoy = new Intl.DateTimeFormat("es-CO", { dateStyle: "long", timeZone: "America/Bogota" }).format(new Date());
    emitir({ t: "inicio", conversacionId: p.conversacionId });

    const r = await ejecutarAgente({
      cliente: cliente(), modelo: MODELO, sistema, herramientas, emitir, senal, sql: corpus,
      historial: inicio.huella && inicio.huella !== huella ? sinPensamiento(previos) : previos,
      nuevo: [`Fecha de hoy: ${hoy}.`, p.contexto, p.pregunta].filter(Boolean).join("\n\n"),
      esfuerzo: inicio.tipo === "consulta" ? "medium" : "high",
      contexto: { ambito, casoId: inicio.caso_id, fuentes },
      exigeAnalisis: inicio.tipo === "analisis" && !inicio.turnos.length,
    });

    const destino = await conFirma(ambito, async (sql) => {
      for (const f of fuentes.cambios)
        await sql(
          `insert into fuentes (firma_id,conversacion_id,etiqueta,tipo,clave,titulo,url,bloques,nota) values (firma_actual(),$1,$2,$3,$4,$5,$6,$7,$8)
           on conflict (conversacion_id,etiqueta) do update set tipo=excluded.tipo, titulo=excluded.titulo, url=excluded.url, bloques=excluded.bloques`,
          [p.conversacionId, f.etiqueta, f.tipo, f.clave, f.titulo, f.url, JSON.stringify(f.bloques), f.nota]);
      await sql(
        `insert into turnos (firma_id,conversacion_id,orden,pregunta,segmentos,verificacion,api,estado) values (firma_actual(),$1,$2,$3,$4,$5,$6,$7)`,
        [p.conversacionId, inicio.turnos.length, p.pregunta, JSON.stringify({ texto: r.respuesta.texto, citas: r.respuesta.citas }), r.respuesta.verificacion, JSON.stringify(r.mensajes), r.respuesta.incompleta ? "incompleto" : "completo"]);
      await sql("update conversaciones set huella=$2, ocupada_hasta=null, actualizado_en=now() where id=$1", [p.conversacionId, huella]);
      await sql(
        `insert into uso (firma_id,usuario_id,conversacion_id,tipo,modelo,entrada,salida,cache_lectura,cache_escritura,busquedas_web,costo_usd) values (firma_actual(),$1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
        [ambito.usuarioId, p.conversacionId, inicio.tipo, MODELO, r.uso.entrada, r.uso.salida, r.uso.cacheLectura, r.uso.cacheEscritura, r.uso.busquedas, costoUsd(MODELO, r.uso)]);
      await auditar(sql, { usuarioId: ambito.usuarioId, accion: `agente.${inicio.tipo}`, entidad: "conversacion", id: p.conversacionId, detalle: { fuentes: fuentes.todas().length } });

      if (r.analisis) {
        await sql("insert into analisis (firma_id,caso_id,conversacion_id,resultado,verificacion) values (firma_actual(),$1,$2,$3,$4)", [inicio.caso_id, p.conversacionId, r.analisis, r.respuesta.verificacion]);
        return `/app/casos/${inicio.caso_id}?vista=analisis`;
      }
      if (inicio.tipo === "redaccion" && r.respuesta.texto) {
        const [b] = await sql<{ id: string; version: number }>(
          `update borradores set contenido=$2, verificacion=$3, version=version+1, estado='borrador', aprobado_por=null, aprobado_en=null, actualizado_en=now() where conversacion_id=$1 returning id,version`,
          [p.conversacionId, sinMarcas(r.respuesta.texto), r.respuesta.verificacion]);
        if (b) {
          await sql("insert into borrador_versiones (firma_id,borrador_id,version,contenido,origen,autor_id) values (firma_actual(),$1,$2,$3,'ia',$4)", [b.id, b.version, sinMarcas(r.respuesta.texto), ambito.usuarioId]);
          return `/app/redaccion/${b.id}`;
        }
      }
    });
    emitir({ t: "fin", respuesta: r.respuesta, fuentes: visibles(fuentes.todas()), destino });
  } catch (e) {
    await liberar().catch(() => {});
    throw e;
  }
}

/** Mensaje seguro para el usuario; el detalle técnico queda en el registro del servidor. */
export function mensajeDeError(e: unknown): string {
  if (e instanceof ErrorAgente) return e.message;
  console.error("[agente]", e);
  if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError) return "La clave de la API de Claude no es válida o no tiene permisos. Avisa a quien administra LexIA.";
  if (e instanceof Anthropic.RateLimitError) return "El servicio de IA está saturado. Espera un minuto y vuelve a intentarlo.";
  if (e instanceof Anthropic.APIConnectionError) return "Se perdió la conexión con el servicio de IA. Tu pregunta no se cobró; inténtalo de nuevo.";
  return "No se pudo completar la respuesta y no se descontó de tu plan. Inténtalo de nuevo.";
}

/** Vuelve a comprobar un borrador editado a mano, con las fuentes que consultó el agente. */
export async function verificarBorrador(ambito: Ambito, conversacionId: string | null, contenido: string) {
  const fs = conversacionId ? await conFirma(ambito, (sql) => sql<Fuente>("select etiqueta,tipo,clave,titulo,url,bloques,nota from fuentes where conversacion_id=$1 order by id", [conversacionId])) : [];
  return verificarTexto(corpus, contenido, new RegistroFuentes(fs).paraVerificar());
}
