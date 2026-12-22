import type { FuenteLeida } from "../corpus/verificador";

export type TipoFuente = "norma" | "sentencia" | "documento" | "registro" | "web";
export type Fuente = { etiqueta: string; tipo: TipoFuente; clave: string; titulo: string; url: string | null; bloques: string[]; nota: string | null };

/** Solo estas contienen el texto mismo; un registro o un resultado web dan noticia de él. */
const COMPLETAS: TipoFuente[] = ["norma", "sentencia", "documento"];

/** Todo lo que el agente ha leído en una conversación. Una cita que no apunte aquí se descarta. */
export class RegistroFuentes {
  private porClave = new Map<string, Fuente>();
  private porEtiqueta = new Map<string, Fuente>();
  readonly cambios = new Set<Fuente>();

  constructor(previas: Fuente[] = []) {
    for (const f of previas) this.guardar(f);
  }
  private guardar(f: Fuente) {
    this.porClave.set(f.clave, f);
    this.porEtiqueta.set(f.etiqueta, f);
  }
  registrar(f: Omit<Fuente, "etiqueta">): Fuente {
    const previa = this.porClave.get(f.clave);
    if (previa) {
      const nuevos = f.bloques.filter((b) => !previa.bloques.includes(b));
      if (nuevos.length || previa.tipo !== f.tipo) this.cambios.add(previa);
      previa.bloques.push(...nuevos);
      if (previa.tipo === "registro") Object.assign(previa, { tipo: f.tipo, titulo: f.titulo, url: f.url ?? previa.url });
      return previa;
    }
    const nueva: Fuente = { ...f, bloques: [...f.bloques], etiqueta: `F${this.porEtiqueta.size + 1}` };
    this.guardar(nueva);
    this.cambios.add(nueva);
    return nueva;
  }
  obtener = (etiqueta: string) => this.porEtiqueta.get(etiqueta);
  todas = () => [...this.porEtiqueta.values()];
  paraVerificar = (): FuenteLeida[] =>
    this.todas().map((f) => ({ etiqueta: f.etiqueta, clave: f.clave, textos: [f.titulo, ...f.bloques], completa: COMPLETAS.includes(f.tipo) }));
}
