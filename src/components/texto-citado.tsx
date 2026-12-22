"use client";
import { memo, useMemo } from "react";
import Markdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import type { Cita } from "@/lib/agente/eventos";
import { extraerReferencias } from "@/lib/corpus/referencias";
import { claveCanonica, type EstadoCita, type Verificacion } from "@/lib/corpus/verificador";
import { ESTADOS } from "@/lib/estados";

type Nodo = { type: string; tagName?: string; value?: string; properties?: Record<string, unknown>; children?: Nodo[] };
const el = (tagName: string, properties: Record<string, unknown>, texto: string): Nodo => ({ type: "element", tagName, properties, children: [{ type: "text", value: texto }] });

/** Convierte las marcas ⟦n⟧ en llamadas a la fuente y resalta cada referencia según su estado. */
function partir(texto: string, estados: Map<string, EstadoCita>, citas: Cita[]): Nodo[] {
  const cortes: { i: number; f: number; nodo: Nodo }[] = [];
  for (const m of texto.matchAll(/⟦(\d+)⟧/g)) {
    const c = citas[Number(m[1])];
    cortes.push({ i: m.index, f: m.index + m[0].length, nodo: c ? el("button", { "data-cita": m[1] }, c.fuente.slice(1)) : { type: "text", value: "" } });
  }
  for (const m of texto.matchAll(/\[COMPLETAR[^\]]*\]/g)) cortes.push({ i: m.index, f: m.index + m[0].length, nodo: el("mark", { "data-tono": "amarillo" }, m[0]) });
  if (estados.size)
    for (const r of extraerReferencias(texto)) {
      const e = estados.get(claveCanonica(r)), i = texto.indexOf(r.texto, r.inicio);
      if (e && i >= 0) cortes.push({ i, f: i + r.texto.length, nodo: el("mark", { "data-tono": ESTADOS[e].tono, title: `${ESTADOS[e].nombre}. ${ESTADOS[e].explica}` }, r.texto) });
    }
  cortes.sort((a, b) => a.i - b.i);
  const salida: Nodo[] = [];
  let p = 0;
  for (const c of cortes) {
    if (c.i < p) continue;
    if (c.i > p) salida.push({ type: "text", value: texto.slice(p, c.i) });
    salida.push(c.nodo);
    p = c.f;
  }
  if (p < texto.length) salida.push({ type: "text", value: texto.slice(p) });
  return salida;
}

export const TextoCitado = memo(function TextoCitado({ texto, citas = [], verificacion, alCitar, documento }: {
  texto: string; citas?: Cita[]; verificacion?: Verificacion | null; alCitar?: (n: number) => void; documento?: boolean;
}) {
  const plugin = useMemo(() => {
    const estados = new Map(verificacion?.citas.map((c) => [c.clave, c.estado]));
    const recorrer = (n: Nodo) => {
      if (n.tagName === "code" || !n.children) return;
      n.children = n.children.flatMap((h) => (h.type === "text" ? partir(h.value ?? "", estados, citas) : (recorrer(h), [h])));
    };
    return () => (arbol: unknown) => recorrer(arbol as Nodo);
  }, [verificacion, citas]);
  const componentes: Components = {
    a: ({ href, children }) => <a href={href} target="_blank" rel="noopener noreferrer">{children}</a>,
    button: ({ children, node }) => {
      const n = Number(node?.properties["data-cita"]);
      return <button type="button" className="llamada" onClick={() => alCitar?.(n)} aria-label={`Ver el pasaje de la fuente ${citas[n]?.fuente}`}>{children}</button>;
    },
  };
  return (
    <div className={documento ? "texto documento" : "texto"}>
      <Markdown remarkPlugins={[remarkGfm]} rehypePlugins={[plugin]} components={componentes} disallowedElements={["img"]}>{texto}</Markdown>
    </div>
  );
});
