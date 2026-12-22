"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { aprobarBorrador, guardarBorrador, nuevoBorrador, resolverCita } from "@/lib/acciones/agente";
import type { Verificacion } from "@/lib/corpus/verificador";
import { PLACEHOLDER, TIPOS_DOCUMENTO } from "@/lib/estados";
import { Enviar, Formulario } from "./formulario";
import { useTarea } from "./tarea";
import { TextoCitado } from "./texto-citado";
import { ListaVerificacion, resumenVerificacion } from "./verificacion";

export function FormRedaccion({ casos, casoId, disponible }: { casos: { id: string; titulo: string }[]; casoId?: string; disponible: boolean }) {
  const [tipo, ponerTipo] = useState(TIPOS_DOCUMENTO[0]);
  const { iniciar, panel, activo } = useTarea();
  return (
    <form className="grid max-w-3xl gap-6" onSubmit={(e) => {
      e.preventDefault();
      const d = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
      void iniciar(async () => {
        const b = await nuevoBorrador({ tipo: d.tipo, titulo: d.titulo, instrucciones: d.instrucciones, casoId: d.caso || null });
        return { conversacionId: b.conversacionId, pregunta: d.instrucciones, alFallar: `/app/redaccion/${b.id}` };
      });
    }}>
      <fieldset disabled={activo} className="grid gap-6">
        <legend className="mb-2 font-semibold">Tipo de documento</legend>
        <div className="flex flex-wrap gap-2">
          {TIPOS_DOCUMENTO.map((t) => (
            <label key={t.id} className="boton font-medium has-checked:border-tinta has-checked:bg-tinta has-checked:text-white has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-tinta">
              <input type="radio" name="tipo" value={t.id} className="sr-only" checked={tipo.id === t.id} onChange={() => ponerTipo(t)} />{t.nombre}</label>))}
        </div>
        <div className="grid gap-5 sm:grid-cols-2">
          <label className="campo">Caso<select className="entrada" name="caso" defaultValue={casoId ?? ""}><option value="">Sin caso</option>{casos.map((c) => <option key={c.id} value={c.id}>{c.titulo}</option>)}</select>
            <small>Con un caso, LexIA usa sus hechos y documentos.</small></label>
          <label className="campo">Título<input className="entrada" name="titulo" maxLength={200} placeholder={tipo.nombre} /></label>
        </div>
        <label className="campo">Qué debe decir<textarea className="entrada" name="instrucciones" rows={8} minLength={10} maxLength={12000} required placeholder={tipo.pide} />
          <small>Los datos que no aparezcan aquí ni en el caso quedarán marcados como [COMPLETAR].</small></label>
        {!activo && <div><button className="boton boton-principal" disabled={!disponible}>Redactar</button></div>}
      </fieldset>
      {!disponible && <p className="aviso aviso-atento">El asistente no está conectado: faltan las credenciales de la API de Claude en el servidor.</p>}
      {panel}
    </form>
  );
}

export type Borrador = { id: string; conversacionId: string | null; contenido: string; version: number; estado: string; instrucciones: string; verificacion: Verificacion | null; resueltas: Record<string, { por: string; en: string }>; ocupada: boolean };

export function Editor({ b, disponible }: { b: Borrador; disponible: boolean }) {
  const router = useRouter();
  const [edicion, ponerEdicion] = useState<string | null>(null);
  const [mensaje, ponerMensaje] = useState<{ error?: string; aviso?: string } | null>(null);
  const [cambios, ponerCambios] = useState("");
  const [guardando, guardar] = useTransition();
  const [resolviendo, resolver] = useTransition();
  const { iniciar, panel, activo } = useTarea();
  const sucio = edicion !== null && edicion !== b.contenido;
  useEffect(() => {
    if (!sucio) return;
    const f = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", f);
    return () => window.removeEventListener("beforeunload", f);
  }, [sucio]);
  useEffect(() => {
    if (!b.ocupada || activo) return;
    const t = setInterval(() => router.refresh(), 5000);
    return () => clearInterval(t);
  }, [b.ocupada, activo, router]);

  const pedir = (pregunta: string) => b.conversacionId && void iniciar(async () => ({ conversacionId: b.conversacionId!, pregunta })).then(() => ponerCambios(""));
  if (!b.contenido)
    return (
      <div className="grid max-w-2xl gap-5">
        <p className="whitespace-pre-wrap border-l-4 border-mesa-honda pl-5">{b.instrucciones}</p>
        {b.ocupada && !activo ? <p className="aviso trabajando">LexIA está redactando este documento</p>
          : !activo && <><p>La redacción no se completó. Tus instrucciones siguen guardadas.</p><button className="boton boton-principal justify-self-start" disabled={!disponible} onClick={() => pedir(b.instrucciones)}>Redactar ahora</button></>}
        {panel}
      </div>
    );

  const huecos = b.contenido.match(PLACEHOLDER)?.length ?? 0;
  const aprobado = b.estado === "aprobado";
  const r = b.verificacion && resumenVerificacion(b.verificacion);
  return (
    <div className="grid gap-10 xl:grid-cols-[minmax(0,1fr)_21rem]">
      <div className="grid min-w-0 content-start gap-4">
        <div className="no-imprimir flex flex-wrap items-center gap-2">
          {edicion === null ? <button className="boton" disabled={activo || b.ocupada} onClick={() => { ponerEdicion(b.contenido); ponerMensaje(null); }}>Editar</button> : (
            <>
              <button className="boton boton-principal" disabled={guardando || !sucio} onClick={() => guardar(async () => {
                const x = await guardarBorrador(b.id, b.version, edicion).catch(() => ({ error: "No se pudo guardar. Tus cambios siguen aquí." }));
                ponerMensaje(x);
                if (!x?.error) ponerEdicion(null);
              })}>{guardando ? "Guardando…" : "Guardar"}</button>
              <button className="boton" onClick={() => { if (!sucio || window.confirm("¿Descartar los cambios sin guardar?")) ponerEdicion(null); }}>Cancelar</button>
              <p className="text-sm text-tinta-media">Usa # para títulos y ** ** para negrilla.</p>
            </>)}
          <a className="boton" href={`/api/borradores/${b.id}/docx`}>Descargar Word</a>
        </div>
        <div role="status">{mensaje && <p className={`aviso ${mensaje.error ? "aviso-error" : ""}`}>{mensaje.error ?? mensaje.aviso}</p>}</div>
        {edicion !== null
          ? <textarea aria-label="Contenido del documento" className="entrada min-h-[70dvh] p-6 font-serif text-[1.0625rem] leading-relaxed" value={edicion} onChange={(e) => ponerEdicion(e.target.value)} />
          : <div className="border border-linea px-5 py-8 shadow-[0_1px_0_var(--color-linea)] sm:px-12 sm:py-14"><TextoCitado documento texto={b.contenido} verificacion={b.verificacion} /></div>}
      </div>
      <aside className="no-imprimir grid content-start gap-8">
        <section className="grid gap-3">
          <h2 className="text-lg">{aprobado ? "Aprobado" : "Antes de aprobar"}</h2>
          {aprobado ? <p>Si lo editas o pides cambios, vuelve a borrador.</p> : (
            <>
              {huecos > 0 && <p><span className="sello" data-tono="amarillo">{huecos} {huecos === 1 ? "dato por completar" : "datos por completar"}</span></p>}
              <Formulario accion={aprobarBorrador.bind(null, b.id, b.version)} className="grid gap-3"><p className="text-[.9375rem]">Al aprobar confirmas que leíste el documento y respondes por su contenido.</p>
                {edicion === null && !activo && <Enviar className="boton boton-principal justify-self-start" ocupado="Comprobando…">Aprobar documento</Enviar>}</Formulario>
            </>)}
        </section>
        {b.conversacionId && (
          <section className="grid gap-3"><h2 className="text-lg">Pedir cambios</h2>
            {!activo && <><label className="sr-only" htmlFor="cambios">Cambios que necesitas</label>
              <textarea id="cambios" className="entrada" rows={3} maxLength={12000} value={cambios} onChange={(e) => ponerCambios(e.target.value)} placeholder="Añade una pretensión subsidiaria de…" />
              <button className="boton justify-self-start" disabled={!disponible || !cambios.trim() || edicion !== null || b.ocupada} onClick={() => pedir(cambios)}>Aplicar cambios</button></>}
            {panel}</section>)}
        {b.verificacion && r && (
          <section className="grid gap-3"><h2 className="text-lg">Citas del documento</h2><p><span className="sello" data-tono={r.tono}>{r.texto}</span></p>
            <ListaVerificacion v={b.verificacion} accion={(clave, pendiente) => {
              const hecha = b.resueltas[clave];
              if (!pendiente) return null;
              if (hecha) return <span className="text-sm"><b>{hecha.por}</b> la comprobó. {!aprobado && <button className="enlace" disabled={resolviendo} onClick={() => resolver(() => resolverCita(b.id, clave, false))}>Deshacer</button>}</span>;
              return aprobado ? null : <button className="enlace text-[.9375rem]" disabled={resolviendo} onClick={() => resolver(() => resolverCita(b.id, clave, true))}>La comprobé yo</button>;
            }} /></section>)}
      </aside>
    </div>
  );
}
