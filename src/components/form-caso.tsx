import { guardarCaso } from "@/lib/acciones/casos";
import { AREAS } from "@/lib/estados";
import { Enviar, Formulario } from "./formulario";

export type Caso = { id: string; titulo: string; area: string; radicado: string | null; cliente: string | null; contraparte: string | null; despacho: string | null; hechos: string; estado: string };
export function FormCaso({ caso }: { caso?: Caso }) {
  const campo = (nombre: keyof Caso, etiqueta: string, max: number) => <label className="campo">{etiqueta}<input className="entrada" name={nombre} maxLength={max} defaultValue={caso?.[nombre] ?? ""} /></label>;
  return (
    <Formulario accion={guardarCaso.bind(null, caso?.id ?? null)} className="grid max-w-3xl gap-5">
      <div className="grid gap-5 sm:grid-cols-[2fr_1fr]">
        <label className="campo">Título<input className="entrada" name="titulo" required maxLength={200} defaultValue={caso?.titulo} placeholder="Rojas contra Transportes del Sur" /></label>
        <label className="campo">Área<select className="entrada" name="area" required defaultValue={caso?.area ?? ""}><option value="" disabled>Elige</option>{AREAS.map((a) => <option key={a}>{a}</option>)}</select></label>
        {campo("cliente", "Cliente", 200)}{campo("contraparte", "Contraparte", 200)}{campo("despacho", "Juzgado o entidad", 200)}{campo("radicado", "Radicado", 60)}
      </div>
      <label className="campo">Hechos<textarea className="entrada" name="hechos" rows={10} maxLength={30000} defaultValue={caso?.hechos} />
        <small>En orden y con fechas. LexIA los usará para el análisis y los escritos; lo que falte lo señalará en vez de suponerlo.</small></label>
      <div><Enviar>{caso ? "Guardar cambios" : "Crear caso"}</Enviar></div>
    </Formulario>
  );
}
