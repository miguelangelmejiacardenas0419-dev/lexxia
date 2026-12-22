"use client";
import { useState } from "react";
import type { Verificacion } from "@/lib/corpus/verificador";
import { TextoCitado } from "./texto-citado";
import { ListaVerificacion, resumenVerificacion } from "./verificacion";

export function Verificador() {
  const [r, poner] = useState<{ texto: string; verificacion: Verificacion } | null>(null);
  const [error, ponerError] = useState("");
  const [ocupado, ponerOcupado] = useState(false);
  async function enviar(d: FormData) {
    ponerOcupado(true);
    ponerError("");
    const x = await fetch("/api/verificar", { method: "POST", body: d }).catch(() => null);
    const j = await x?.json().catch(() => null);
    ponerOcupado(false);
    if (x?.ok) poner(j); else ponerError(j?.mensaje ?? "No se pudo comprobar. Inténtalo de nuevo.");
  }
  if (r) {
    const s = resumenVerificacion(r.verificacion);
    return (
      <div className="grid gap-10 xl:grid-cols-[minmax(0,1fr)_21rem]">
        <div className="grid min-w-0 content-start gap-5"><button className="boton justify-self-start" onClick={() => poner(null)}>Comprobar otro texto</button><TextoCitado texto={r.texto} verificacion={r.verificacion} /></div>
        <aside className="grid content-start gap-3"><h2 className="text-lg">Resultado</h2><p role="status"><span className="sello" data-tono={s.tono}>{s.texto}</span></p><ListaVerificacion v={r.verificacion} /></aside>
      </div>
    );
  }
  return (
    <form className="grid max-w-3xl gap-5" onSubmit={(e) => { e.preventDefault(); void enviar(new FormData(e.currentTarget)); }}>
      <label className="campo">Texto con citas<textarea className="entrada" name="texto" rows={12} placeholder="Pega aquí una demanda, una respuesta de otra herramienta de IA o el escrito de la contraparte" /></label>
      <label className="campo">O elige un archivo<input className="entrada file:mr-3 file:border-0 file:bg-transparent file:font-semibold" type="file" name="archivo" accept=".pdf,.docx,.txt" /><small>PDF, Word o texto. No se guarda.</small></label>
      {error && <p role="alert" className="aviso aviso-error">{error}</p>}
      <div><button className="boton boton-principal" disabled={ocupado}>{ocupado ? "Comprobando…" : "Comprobar citas"}</button></div>
    </form>
  );
}
