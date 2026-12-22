"use client";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { Cita, FuenteVisible, Respuesta } from "@/lib/agente/eventos";
import { sinMarcas } from "@/lib/agente/eventos";
import { nuevaConversacion } from "@/lib/acciones/agente";
import { detener, transmitir } from "./flujo";
import { Pasos } from "./pasos";
import { TextoCitado } from "./texto-citado";
import { ListaVerificacion, resumenVerificacion } from "./verificacion";

export type Turno = { pregunta: string; respuesta: Respuesta };
type EnCurso = { pregunta: string; pasos: string[]; texto: string; citas: Cita[] };

const EJEMPLOS = [
  "¿Qué requisitos debe cumplir una tutela contra una providencia judicial?",
  "Mi cliente fue despedida estando embarazada y con contrato a término fijo. ¿Qué protección tiene?",
  "¿Cuándo procede la tutela para reclamar una pensión de vejez?",
];

export function Chat({ id: inicial, casoId = null, turnos: previos = [], fuentes: fuentesPrevias = [], ocupada = false, disponible, borrador = "" }: {
  id?: string; casoId?: string | null; turnos?: Turno[]; fuentes?: FuenteVisible[]; ocupada?: boolean; disponible: boolean; borrador?: string;
}) {
  const router = useRouter();
  const [id, ponerId] = useState(inicial);
  const [turnos, ponerTurnos] = useState(previos);
  const [fuentes, ponerFuentes] = useState(fuentesPrevias);
  const [enCurso, ponerEnCurso] = useState<EnCurso | null>(null);
  const [error, ponerError] = useState("");
  const [texto, ponerTexto] = useState(borrador);
  const [activa, ponerActiva] = useState<Cita | null>(null);
  const fin = useRef<HTMLDivElement>(null);

  // Al recargar los datos del servidor (respuesta terminada en segundo plano) se adoptan los turnos nuevos.
  if (previos.length > turnos.length) {
    ponerTurnos(previos);
    ponerFuentes(fuentesPrevias);
  }
  useEffect(() => {
    if (!ocupada || enCurso) return;
    const t = setInterval(() => router.refresh(), 5000);
    return () => clearInterval(t);
  }, [ocupada, enCurso, router]);

  async function enviar(pregunta: string) {
    if (!pregunta.trim() || enCurso) return;
    ponerError("");
    ponerActiva(null);
    ponerTexto("");
    ponerEnCurso({ pregunta, pasos: [], texto: "", citas: [] });
    requestAnimationFrame(() => fin.current?.scrollIntoView({ block: "end", behavior: "smooth" }));
    let conv = id;
    try {
      if (!conv) {
        conv = await nuevaConversacion(pregunta, casoId);
        ponerId(conv);
        window.history.replaceState(null, "", `/app/asistente/${conv}`);
      }
    } catch {
      ponerEnCurso(null);
      ponerTexto(pregunta);
      return ponerError("No se pudo abrir la conversación. Inténtalo de nuevo.");
    }
    await transmitir(conv, pregunta, (e) => {
      if (e.t === "fin") {
        ponerTurnos((t) => [...t, { pregunta, respuesta: e.respuesta }]);
        ponerFuentes(e.fuentes);
        ponerEnCurso(null);
      } else if (e.t === "error") {
        ponerError(e.mensaje);
        ponerTexto(pregunta);
        ponerEnCurso(null);
      } else
        ponerEnCurso((c) => {
          if (!c) return c;
          switch (e.t) {
            case "paso": return { ...c, pasos: [...c.pasos, e.texto] };
            case "texto": return { ...c, texto: c.texto + e.d };
            case "cita": return { ...c, citas: [...c.citas, e.cita] };
            case "limpiar": return { ...c, texto: "", citas: [] };
            default: return c;
          }
        });
    });
  }

  const ultima = turnos.at(-1)?.respuesta;
  const vacio = !turnos.length && !enCurso;
  const fuenteActiva = activa && fuentes.find((f) => f.etiqueta === activa.fuente);
  return (
    <div className="grid gap-10 xl:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="flex min-w-0 flex-col gap-8 lg:min-h-[calc(100dvh-10rem)]">
        {vacio && !ocupada && (
          <div className="grid gap-3">
            <p className="max-w-[62ch]">Pregunta como se lo pedirías a un colega que va a revisar la norma y la jurisprudencia antes de contestar. Verás el pasaje de cada fuente que use, y las citas que no se puedan comprobar aparecerán resaltadas.</p>
            <ul className="grid justify-items-start gap-2">
              {EJEMPLOS.map((e) => <li key={e}><button className="enlace text-left" onClick={() => ponerTexto(e)}>{e}</button></li>)}
            </ul>
          </div>
        )}
        {turnos.map((t, i) => <TurnoCompleto key={i} t={t} alCitar={(n) => ponerActiva(t.respuesta.citas[n])} />)}
        {enCurso && (
          <article className="grid gap-4">
            <Pregunta>{enCurso.pregunta}</Pregunta>
            <Pasos pasos={enCurso.pasos} activo={!enCurso.texto} />
            {enCurso.texto && <TextoCitado texto={enCurso.texto} citas={enCurso.citas} alCitar={(n) => ponerActiva(enCurso.citas[n])} />}
          </article>
        )}
        {ocupada && !enCurso && <p className="aviso" role="status">LexIA sigue trabajando en la última pregunta. La respuesta aparecerá aquí.</p>}
        <div ref={fin} />
        <form className="no-imprimir sticky bottom-0 mt-auto grid gap-2 bg-papel pb-4 pt-2" onSubmit={(e) => { e.preventDefault(); void enviar(texto); }}>
          {error && <p role="alert" className="aviso aviso-error">{error}</p>}
          {!disponible && <p className="aviso aviso-atento">El asistente todavía no está conectado: el servidor no tiene credenciales de la API de Claude. El verificador y la biblioteca sí funcionan.</p>}
          <label className="sr-only" htmlFor="pregunta">Tu pregunta</label>
          <textarea id="pregunta" className="entrada" rows={3} maxLength={12000} value={texto} disabled={!disponible}
            placeholder={turnos.length ? "Continúa la consulta" : "Describe el problema jurídico"}
            onChange={(e) => ponerTexto(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void enviar(texto); } }} />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-tinta-media">LexIA puede equivocarse. Revisa cada resultado antes de usarlo.</p>
            {enCurso ? <button type="button" className="boton" disabled={!id} onClick={() => id && void detener(id)}>Detener</button>
              : <button className="boton boton-principal" disabled={!disponible || !texto.trim() || ocupada}>Preguntar</button>}
          </div>
        </form>
      </div>

      <aside aria-label="Fuentes y verificación" className="grid content-start gap-8 xl:sticky xl:top-9 xl:max-h-[calc(100dvh-4.5rem)] xl:overflow-y-auto">
        {activa && (
          <section aria-live="polite" className="grid gap-2 bg-papel max-xl:fixed max-xl:inset-x-0 max-xl:bottom-0 max-xl:z-10 max-xl:max-h-[60dvh] max-xl:overflow-y-auto max-xl:border-t-4 max-xl:border-tinta max-xl:p-5">
            <div className="flex items-start justify-between gap-3">
              <h2 className="text-base">{fuenteActiva?.titulo ?? activa.fuente}</h2>
              <button className="enlace text-sm" onClick={() => ponerActiva(null)}>Cerrar</button>
            </div>
            <p className="font-serif leading-relaxed"><mark data-tono="verde">{activa.pasaje}</mark></p>
            {fuenteActiva?.url && <a className="enlace justify-self-start text-[.9375rem]" href={fuenteActiva.url} target="_blank" rel="noopener noreferrer">Abrir la fuente oficial</a>}
          </section>
        )}
        {ultima && ultima.verificacion.citas.length + ultima.verificacion.literales.length > 0 && (
          <section className="grid gap-3"><h2 className="text-base">Citas de la última respuesta</h2><ListaVerificacion v={ultima.verificacion} /></section>
        )}
        {fuentes.length > 0 && (
          <section className="grid gap-3">
            <h2 className="text-base">Fuentes consultadas</h2>
            <ol className="grid gap-2 text-[.9375rem]">
              {fuentes.map((f) => (
                <li key={f.etiqueta} className="flex items-baseline gap-2"><span className="llamada" aria-hidden>{f.etiqueta.slice(1)}</span>
                  {f.url ? <a className="enlace" href={f.url} target="_blank" rel="noopener noreferrer">{f.titulo}</a> : <span>{f.titulo}</span>}</li>
              ))}
            </ol>
          </section>
        )}
      </aside>
    </div>
  );
}

const Pregunta = ({ children }: { children: string }) => <h2 className="max-w-[60ch] whitespace-pre-wrap text-lg leading-snug wrap-anywhere">{children}</h2>;

function TurnoCompleto({ t, alCitar }: { t: Turno; alCitar: (n: number) => void }) {
  const [copiado, poner] = useState(false);
  const r = resumenVerificacion(t.respuesta.verificacion);
  return (
    <article className="grid gap-4 border-b border-mesa-honda pb-7">
      <Pregunta>{t.pregunta}</Pregunta>
      <TextoCitado texto={t.respuesta.texto} citas={t.respuesta.citas} verificacion={t.respuesta.verificacion} alCitar={alCitar} />
      {t.respuesta.incompleta && <p className="aviso aviso-atento">La respuesta quedó incompleta por su extensión. Pide que continúe o divide la pregunta.</p>}
      <p className="flex flex-wrap items-center gap-4 text-sm">
        <span className="sello" data-tono={r.tono}>{r.texto}</span>
        <button className="enlace" onClick={() => void navigator.clipboard.writeText(sinMarcas(t.respuesta.texto)).then(() => { poner(true); setTimeout(() => poner(false), 2000); })}>{copiado ? "Copiado" : "Copiar texto"}</button>
      </p>
    </article>
  );
}
