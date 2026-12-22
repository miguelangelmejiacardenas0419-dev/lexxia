"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { detener, transmitir } from "./flujo";
import { Pasos } from "./pasos";

/** Trabajo largo del agente (análisis o redacción): muestra los pasos y lleva al resultado. */
export function useTarea() {
  const router = useRouter();
  const [t, poner] = useState<{ id?: string; pasos: string[]; activo: boolean; error?: string; escrito: number }>({ pasos: [], activo: false, escrito: 0 });
  async function iniciar(preparar: () => Promise<{ conversacionId: string; pregunta: string; alFallar?: string }>) {
    poner({ pasos: [], activo: true, escrito: 0 });
    let destino: string | undefined, fallo: string | undefined;
    try {
      const { conversacionId, pregunta, alFallar } = await preparar();
      poner((x) => ({ ...x, id: conversacionId }));
      await transmitir(conversacionId, pregunta, (e) => {
        if (e.t === "paso") poner((x) => ({ ...x, pasos: [...x.pasos, e.texto] }));
        if (e.t === "texto") poner((x) => ({ ...x, escrito: x.escrito + e.d.length }));
        if (e.t === "limpiar") poner((x) => ({ ...x, escrito: 0 }));
        if (e.t === "fin") destino = e.destino;
        if (e.t === "error") fallo = e.mensaje;
      });
      if (fallo && alFallar) router.push(alFallar);
    } catch (e) {
      console.error(e);
      fallo = "No se pudo empezar. Revisa los datos e inténtalo de nuevo.";
    }
    poner((x) => ({ ...x, activo: false, error: fallo }));
    if (destino) router.push(destino);
    router.refresh();
  }
  const panel = (t.activo || t.error) && (
    <div className="grid justify-items-start gap-3">
      {t.activo && (
        <>
          <Pasos pasos={t.pasos} activo={!t.escrito} />
          {t.escrito > 0 && <p className="trabajando font-semibold">Escribiendo el documento ({Math.round(t.escrito / 6).toLocaleString("es-CO")} palabras)</p>}
          <p className="text-sm text-tinta-media">Puede tardar varios minutos. Si cierras la página, el trabajo continúa y lo encontrarás guardado.</p>
          <button type="button" className="boton" disabled={!t.id} onClick={() => t.id && void detener(t.id)}>Detener</button>
        </>
      )}
      {t.error && <p role="alert" className="aviso aviso-error">{t.error}</p>}
    </div>
  );
  return { iniciar, panel, activo: t.activo };
}
