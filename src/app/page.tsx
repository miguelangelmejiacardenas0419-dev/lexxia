import Link from "next/link";
import { Marca } from "@/components/marca";
import { TextoCitado } from "@/components/texto-citado";
import { verificarTexto, type Verificacion } from "@/lib/corpus/verificador";
import { corpus } from "@/lib/db";
import { ESTADOS } from "@/lib/estados";
import { pesos, PLANES } from "@/lib/planes";
import { usuarioActual } from "@/lib/sesion";

const MUESTRA = "La trabajadora fue despedida en el séptimo mes de embarazo, sin permiso del inspector. La protegen el artículo 239 del Código Sustantivo del Trabajo y la Sentencia SU-070 de 2013. La conciliación se intentó conforme a la Ley 640 de 2001, y así lo reiteró la Corte en la Sentencia T-9999 de 2015.";
/** La muestra pasa por el verificador real; el resultado se guarda una hora para no consultar en cada visita. */
let guardada: { hasta: number; v: Verificacion } | undefined;
async function muestra() {
  if (guardada && guardada.hasta > Date.now()) return guardada.v;
  try {
    const v = await verificarTexto(corpus, MUESTRA);
    guardada = { hasta: Date.now() + 3_600_000, v };
    return v;
  } catch {
    return null;
  }
}

const PASOS = [
  ["Reúne el expediente", "Escribe los hechos y sube demandas, contratos y pruebas en PDF o Word."],
  ["Pide el análisis", "Argumentos de ambas partes, riesgos, términos y vacíos. Un argumento sin fuente no se acepta."],
  ["Redacta", "Tutelas, demandas, contratos, recursos y conceptos. Lo que falte queda marcado, no inventado."],
  ["Revisa y aprueba", "No se puede aprobar un escrito con citas sin comprobar o datos sin completar. Tu aprobación queda registrada."],
] as const;

export default async function Portada() {
  const [v, u] = await Promise.all([muestra(), usuarioActual()]);
  return (
    <div className="bg-papel">
      <header className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-5 sm:px-8"><Marca />
        <nav className="flex items-center gap-2 sm:gap-4">{u ? <Link className="boton boton-principal" href="/app">Abrir LexIA</Link> : <><Link className="px-2 font-semibold" href="/ingresar">Ingresar</Link><Link className="boton boton-principal" href="/registro">Probar 14 días</Link></>}</nav></header>
      <main>
        <section className="bg-mesa">
          <div className="mx-auto grid max-w-6xl gap-10 px-5 py-14 sm:px-8 lg:py-20">
            <div className="grid gap-5">
              <h1 className="max-w-[17ch] text-[clamp(2.3rem,6vw,4.4rem)] leading-[1.02] [font-stretch:118%]">Antes de firmar, sabrás qué citas existen</h1>
              <p className="max-w-[56ch] text-lg">LexIA investiga, analiza casos y redacta en derecho colombiano. Después comprueba cada ley y cada sentencia contra los registros oficiales, y te muestra lo que no pudo confirmar.</p>
            </div>
            {v && (
              <figure className="grid gap-x-10 gap-y-6 bg-papel p-6 sm:p-10 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
                <div className="[&_.texto]:text-xl [&_.texto]:leading-[1.75] sm:[&_.texto]:text-2xl sm:[&_.texto]:leading-[1.7]"><TextoCitado texto={MUESTRA} verificacion={v} /></div>
                <ul className="grid content-start gap-4 lg:pt-2">
                  {v.citas.map((c) => <li key={c.clave} data-tono={ESTADOS[c.estado].tono} className="border-l-4 pl-3 text-[.9375rem]" style={{ borderColor: "var(--trazo)" }}><b>{c.texto}</b><br />{ESTADOS[c.estado].nombre}. <span className="text-tinta-media">{c.detalle}</span></li>)}
                </ul>
                <figcaption className="text-sm text-tinta-media lg:col-span-2">Párrafo de ejemplo con dos citas malas a propósito, comprobado por el verificador de LexIA.</figcaption>
              </figure>
            )}
          </div>
        </section>

        <section className="mx-auto grid max-w-6xl gap-8 px-5 py-16 sm:px-8 lg:grid-cols-[1fr_2fr]">
          <h2 className="text-3xl">Del expediente al escrito firmado</h2>
          <ol className="grid gap-6 sm:grid-cols-2">{PASOS.map(([t, d], i) => <li key={t} className="grid grid-cols-[2rem_1fr] gap-x-2"><span className="text-xl font-bold">{i + 1}</span><div><h3 className="text-xl">{t}</h3><p className="mt-1">{d}</p></div></li>)}</ol>
        </section>

        <section className="bg-tinta text-white">
          <div className="mx-auto grid max-w-6xl gap-8 px-5 py-16 sm:px-8 lg:grid-cols-[1fr_2fr]">
            <h2 className="text-3xl">Qué comprueba y qué no</h2>
            <div className="grid gap-5 text-lg">
              <p>Leyes, decretos y su vigencia, contra el registro SUIN-Juriscol. Sentencias de la Corte Constitucional desde 1992, contra su relatoría. LexIA lee el texto de las sentencias antes de apoyarse en ellas y cita el pasaje exacto.</p>
              <p>La Corte Suprema y el Consejo de Estado no publican un registro abierto completo. LexIA los busca en sus sitios oficiales, pero esas citas te las entrega marcadas para que las compruebes.</p>
              <p>Los registros tienen fecha de corte. Una norma muy reciente puede aparecer sin confirmar aunque exista. LexIA apoya tu criterio; la revisión y la firma son tuyas.</p>
            </div>
          </div>
        </section>

        <section className="mx-auto grid max-w-6xl gap-8 px-5 py-16 sm:px-8">
          <h2 className="text-3xl">Planes</h2>
          <div className="overflow-x-auto"><table className="w-full min-w-2xl text-left">
            <thead><tr className="border-b-2 border-tinta text-lg"><th className="py-3 pr-4">Plan</th><th className="py-3 pr-4">Precio al mes</th><th className="py-3 pr-4">Consultas al mes</th><th className="py-3 pr-4">Usuarios</th><th className="py-3">Casos activos</th></tr></thead>
            <tbody>{Object.values(PLANES).map((p) => <tr key={p.nombre} className="border-b border-linea"><td className="py-4 pr-4"><b className="text-xl">{p.nombre}</b><br /><span className="text-tinta-media">{p.resumen}</span></td><td className="py-4 pr-4 text-xl font-semibold">{p.precioCop ? pesos(p.precioCop) : "Gratis"}</td><td className="py-4 pr-4">{p.consultasMes}</td><td className="py-4 pr-4">{p.usuarios}</td><td className="py-4">{p.casos.toLocaleString("es-CO")}</td></tr>)}</tbody></table></div>
          <p>Un análisis de caso o una redacción cuenta como una consulta. El verificador no tiene límite en ningún plan.</p>
          <div><Link className="boton boton-principal" href={u ? "/app" : "/registro"}>{u ? "Abrir LexIA" : "Probar 14 días sin tarjeta"}</Link></div>
        </section>
      </main>
      <footer className="border-t border-linea"><p className="mx-auto max-w-6xl px-5 py-8 text-sm text-tinta-media sm:px-8">Registros de SUIN-Juriscol y de la Corte Constitucional publicados en Datos Abiertos Colombia, licencia CC BY-SA 4.0. LexIA no es un producto de esas entidades ni presta asesoría jurídica al público.</p></footer>
    </div>
  );
}
