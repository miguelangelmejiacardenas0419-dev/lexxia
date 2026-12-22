import type { Analisis } from "@/lib/agente/analisis";
import type { Verificacion } from "@/lib/corpus/verificador";
import { TextoCitado } from "./texto-citado";
import { ListaVerificacion, resumenVerificacion } from "./verificacion";

export type FuenteConTexto = { etiqueta: string; titulo: string; url: string | null; bloques: string[] };
const TONO = { alto: "rosa", medio: "amarillo", bajo: "verde" } as const;

const Fuentes = ({ de }: { de: string[] }) => de.length ? <p className="text-sm text-tinta-media">Fuentes {de.map((f) => <a key={f} className="llamada" href={`#fuente-${f}`} aria-label={`Fuente ${f}`}>{f.slice(1)}</a>)}</p> : null;
const Puntos = ({ de, v }: { de: Analisis["a_favor"]; v: Verificacion }) => de.length
    ? <ul className="grid gap-5">{de.map((p, i) => <li key={i} className="grid gap-1.5"><h4 className="font-semibold">{p.titulo}</h4><TextoCitado texto={p.desarrollo} verificacion={v} /><Fuentes de={p.fuentes} /></li>)}</ul>
    : <p className="text-tinta-media">Sin argumentos respaldados por una fuente.</p>;

export function VistaAnalisis({ a, v, fuentes }: { a: Analisis; v: Verificacion; fuentes: FuenteConTexto[] }) {
  const r = resumenVerificacion(v);
  return (
    <div className="grid gap-10 xl:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="grid min-w-0 gap-10">
        <section className="grid gap-4"><TextoCitado texto={a.resumen} verificacion={v} />
          <div className="grid gap-2"><h3 className="text-lg">Problemas jurídicos</h3><ul className="texto list-disc pl-5">{a.problemas.map((p, i) => <li key={i}>{p}</li>)}</ul></div></section>
        <section className="grid gap-8 lg:grid-cols-2">
          <div className="grid content-start gap-4"><h3 className="border-b-2 border-tinta pb-1 text-lg">A favor del cliente</h3><Puntos de={a.a_favor} v={v} /></div>
          <div className="grid content-start gap-4"><h3 className="border-b-2 border-tinta pb-1 text-lg">Lo que dirá la contraparte</h3><Puntos de={a.en_contra} v={v} /></div>
        </section>
        {a.riesgos.length > 0 && <section className="grid gap-4"><h3 className="border-b-2 border-tinta pb-1 text-lg">Riesgos</h3>
          <ul className="grid gap-6">{a.riesgos.map((x, i) => (
            <li key={i} className="grid gap-1.5"><h4 className="flex flex-wrap items-center gap-2 font-semibold">{x.titulo} <span className="sello" data-tono={TONO[x.nivel]}>Riesgo {x.nivel}</span></h4>
              <TextoCitado texto={x.desarrollo} verificacion={v} /><p className="max-w-[74ch]"><b>Cómo reducirlo:</b> {x.mitigacion}</p><Fuentes de={x.fuentes} /></li>))}</ul></section>}
        {a.terminos.length > 0 && <section className="grid gap-3"><h3 className="text-lg">Términos y caducidad</h3>
          <div className="overflow-x-auto"><table className="w-full min-w-xl text-left text-[.9375rem]"><thead><tr className="border-b-2 border-tinta"><th className="py-2 pr-4">Asunto</th><th className="py-2 pr-4">Plazo</th><th className="py-2 pr-4">Estado</th><th className="py-2">Fuente</th></tr></thead>
            <tbody>{a.terminos.map((t, i) => <tr key={i} className="border-b border-linea align-top"><td className="py-2 pr-4 font-semibold">{t.asunto}</td><td className="py-2 pr-4">{t.plazo}</td><td className="py-2 pr-4">{t.estado}</td><td className="py-2">{t.fuentes.map((f) => <a key={f} className="llamada" href={`#fuente-${f}`}>{f.slice(1)}</a>)}</td></tr>)}</tbody></table></div></section>}
        <section className="grid gap-8 lg:grid-cols-2">
          <div className="grid content-start gap-3"><h3 className="text-lg">Qué falta</h3>{a.vacios.length ? <ul className="list-disc pl-5">{a.vacios.map((x, i) => <li key={i} className="mb-2">{x}</li>)}</ul> : <p>LexIA no señaló vacíos.</p>}</div>
          <div className="grid content-start gap-3"><h3 className="text-lg">Siguientes pasos</h3><ol className="list-decimal pl-5">{a.estrategia.map((x, i) => <li key={i} className="mb-2">{x}</li>)}</ol></div>
        </section>
        <section className="grid gap-2"><h3 className="text-lg">Fuentes consultadas</h3>
          {fuentes.map((f) => (
            <details key={f.etiqueta} id={`fuente-${f.etiqueta}`} className="scroll-mt-6 border-b border-mesa-honda py-2 target:bg-mesa">
              <summary><span className="llamada">{f.etiqueta.slice(1)}</span> {f.titulo}</summary>
              <div className="texto mt-3 max-h-96 overflow-y-auto pl-5 text-base">{f.bloques.map((b, i) => <p key={i} className="whitespace-pre-line">{b}</p>)}</div>
              {f.url && <p className="mt-2 pl-5"><a className="enlace" href={f.url} target="_blank" rel="noopener noreferrer">Abrir la fuente oficial</a></p>}
            </details>))}</section>
      </div>
      <aside className="grid content-start gap-3"><h3 className="text-base">Comprobación de citas</h3><p><span className="sello" data-tono={r.tono}>{r.texto}</span></p><ListaVerificacion v={v} /></aside>
    </div>
  );
}
