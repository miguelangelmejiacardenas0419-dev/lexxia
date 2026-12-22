/** La relatoría publica T-760-08.htm y C-355-06.htm, pero SU020-20.htm sin el primer guion. */
export function urlSentencia(tipo: string, numero: number, sufijo: string, anio: number): string {
  const n = String(numero).padStart(3, "0") + sufijo;
  const archivo = `${tipo === "SU" ? "SU" : `${tipo}-`}${n}-${String(anio % 100).padStart(2, "0")}`;
  return `https://www.corteconstitucional.gov.co/relatoria/${anio}/${archivo}.htm`;
}

/** Registro oficial de la norma en Datos Abiertos, para que cualquiera pueda comprobarlo. */
export function urlRegistroNorma(tipo: string, numero: string, anio: number): string {
  const q = new URLSearchParams({ tipo, n_mero: numero, a_o: String(anio) });
  return `https://www.datos.gov.co/resource/fiev-nid6.json?${q}`;
}

/** Sitios del Estado colombiano donde el agente puede buscar normas y jurisprudencia. */
export const DOMINIOS_OFICIALES = [
  "corteconstitucional.gov.co",
  "cortesuprema.gov.co",
  "consejodeestado.gov.co",
  "ramajudicial.gov.co",
  "suin-juriscol.gov.co",
  "funcionpublica.gov.co",
  "secretariasenado.gov.co",
  "minjusticia.gov.co",
  "mintrabajo.gov.co",
  "sic.gov.co",
  "supersociedades.gov.co",
  "dian.gov.co",
  "alcaldiabogota.gov.co",
  "imprenta.gov.co",
];
