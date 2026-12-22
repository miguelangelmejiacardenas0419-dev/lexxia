import type { Verificacion } from "@/lib/corpus/verificador";
import { PENDIENTES } from "@/lib/corpus/verificador";
import { ESTADOS, porGravedad } from "@/lib/estados";

const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;

export function resumenVerificacion(v: Verificacion) {
  const malas = v.citas.filter((c) => PENDIENTES.includes(c.estado)).length + v.literales.filter((l) => !l.encontrada).length;
  if (!v.citas.length && !v.literales.length) return { tono: "amarillo" as const, texto: "No cita normas ni sentencias" };
  return malas
    ? { tono: v.citas.some((c) => ESTADOS[c.estado].tono === "rosa") ? ("rosa" as const) : ("amarillo" as const), texto: `${plural(malas, "cita por revisar", "citas por revisar")} de ${v.citas.length + v.literales.length}` }
    : { tono: "verde" as const, texto: plural(v.citas.length + v.literales.length, "cita comprobada", "citas comprobadas") };
}

/** Lista de citas con su estado. «accion» permite añadir un control por cita (p. ej. darla por comprobada). */
export function ListaVerificacion({ v, accion }: { v: Verificacion; accion?: (clave: string, pendiente: boolean) => React.ReactNode }) {
  return (
    <ul className="grid gap-3 text-[.9375rem]">
      {porGravedad(v).map((c) => (
        <li key={c.clave} className="border-l-4 pl-3" data-tono={ESTADOS[c.estado].tono} style={{ borderColor: "var(--trazo)" }}>
          <p className="font-semibold">{c.texto}</p>
          <p className="text-tinta-media"><span className="font-semibold text-tinta">{ESTADOS[c.estado].nombre}.</span> {c.detalle}</p>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            {c.url && <a className="enlace" href={c.url} target="_blank" rel="noopener noreferrer">Abrir registro oficial</a>}
            {accion?.(c.clave, PENDIENTES.includes(c.estado))}
          </div>
        </li>
      ))}
      {v.literales.filter((l) => !l.encontrada).map((l) => (
        <li key={l.texto} className="border-l-4 pl-3" data-tono="rosa" style={{ borderColor: "var(--trazo)" }}>
          <p className="font-serif">«{l.texto.length > 180 ? `${l.texto.slice(0, 180)}…` : l.texto}»</p>
          <p className="text-tinta-media"><span className="font-semibold text-tinta">Texto no localizado.</span> Este entrecomillado no aparece en ninguna fuente consultada.</p>
          {accion?.(`literal:${l.texto.slice(0, 120)}`, true)}
        </li>
      ))}
    </ul>
  );
}
