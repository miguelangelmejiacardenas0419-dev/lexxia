"use client";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { nuevoAnalisis } from "@/lib/acciones/agente";
import { useTarea } from "./tarea";

export function BotonAnalisis({ casoId, disponible, repetir }: { casoId: string; disponible: boolean; repetir: boolean }) {
  const { iniciar, panel, activo } = useTarea();
  return (
    <div className="grid gap-4">
      {!activo && <button className={`boton justify-self-start ${repetir ? "" : "boton-principal"}`} disabled={!disponible}
        onClick={() => void iniciar(async () => ({ conversacionId: await nuevoAnalisis(casoId), pregunta: "Analiza este caso." }))}>{repetir ? "Analizar de nuevo" : "Analizar el caso"}</button>}
      {!disponible && <p className="aviso aviso-atento justify-self-start">El asistente no está conectado: faltan las credenciales de la API de Claude en el servidor.</p>}
      {panel}
    </div>
  );
}

export function SubirDocumentos({ casoId }: { casoId: string }) {
  const router = useRouter();
  const entrada = useRef<HTMLInputElement>(null);
  const [cola, poner] = useState<{ nombre: string; estado: string; error?: boolean }[]>([]);
  const [encima, ponerEncima] = useState(false);
  const ocupado = cola.some((c) => c.estado === "Subiendo…");
  async function subir(archivos: FileList | null) {
    const lista = [...(archivos ?? [])];
    poner(lista.map((a) => ({ nombre: a.name, estado: "Subiendo…" })));
    for (const [i, a] of lista.entries()) {
      const d = new FormData();
      d.append("archivo", a);
      const r = await fetch(`/api/casos/${casoId}/documentos`, { method: "POST", body: d }).catch(() => null);
      const j = await r?.json().catch(() => null);
      const estado = r?.ok ? (j.estado === "sin_texto" ? "Guardado, pero es una imagen sin texto: LexIA no podrá leerlo." : "Guardado") : j?.mensaje ?? "No se pudo subir. Inténtalo de nuevo.";
      poner((c) => c.map((x, k) => (k === i ? { ...x, estado, error: !r?.ok || j?.estado === "sin_texto" } : x)));
    }
    if (entrada.current) entrada.current.value = "";
    router.refresh();
  }
  return (
    <div className="grid gap-3">
      <div onDragOver={(e) => { e.preventDefault(); ponerEncima(true); }} onDragLeave={() => ponerEncima(false)}
        onDrop={(e) => { e.preventDefault(); ponerEncima(false); if (!ocupado) void subir(e.dataTransfer.files); }}
        className={`flex flex-wrap items-center gap-4 rounded-md border-2 border-dashed p-5 ${encima ? "border-tapete bg-mesa" : "border-linea"}`}>
        <label className={`boton focus-within:outline-3 focus-within:outline-offset-2 focus-within:outline-tinta ${ocupado ? "opacity-55" : ""}`}>
          {ocupado ? "Subiendo…" : "Subir documentos"}
          <input ref={entrada} type="file" multiple accept=".pdf,.docx,.txt" className="sr-only" disabled={ocupado} onChange={(e) => void subir(e.target.files)} />
        </label>
        <p className="text-sm text-tinta-media">Arrastra aquí o elige archivos PDF, Word (.docx) o texto, de hasta 15 MB cada uno.</p>
      </div>
      <ul role="status" className="grid gap-1 text-[.9375rem]">{cola.map((c, i) => <li key={i}><b>{c.nombre}</b>: <span className={c.error ? "text-rosa-hondo" : ""}>{c.estado}</span></li>)}</ul>
    </div>
  );
}
