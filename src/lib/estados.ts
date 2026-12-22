import type { EstadoCita, Verificacion } from "./corpus/verificador";

export type Tono = "verde" | "amarillo" | "rosa";
export const ESTADOS: Record<EstadoCita, { nombre: string; tono: Tono; explica: string }> = {
  consultada: { nombre: "Texto leído", tono: "verde", explica: "Existe y LexIA leyó su texto en esta investigación." },
  respaldada: { nombre: "Respaldada", tono: "verde", explica: "Existe y la menciona una fuente consultada; su texto completo no se leyó." },
  existe: { nombre: "Existe", tono: "verde", explica: "Figura en el registro oficial. No se comprobó qué dice." },
  sin_cobertura: { nombre: "Sin registro abierto", tono: "amarillo", explica: "No hay un registro abierto donde comprobarla. Verifícala a mano." },
  articulo_dudoso: { nombre: "Artículo dudoso", tono: "amarillo", explica: "La norma existe, pero ese artículo no parece existir." },
  no_vigente: { nombre: "No vigente", tono: "rosa", explica: "El registro oficial la marca como derogada o sin vigor." },
  no_encontrada: { nombre: "No encontrada", tono: "rosa", explica: "No figura en el registro oficial. Puede no existir." },
};
const ORDEN: EstadoCita[] = ["no_encontrada", "no_vigente", "articulo_dudoso", "sin_cobertura", "existe", "respaldada", "consultada"];
export const porGravedad = (v: Verificacion) => [...v.citas].sort((a, b) => ORDEN.indexOf(a.estado) - ORDEN.indexOf(b.estado));

export const AREAS = ["Civil", "Comercial", "Laboral", "Administrativo", "Constitucional", "Penal", "Familia", "Tributario", "Consumidor", "Otra"] as const;

export type TipoDocumento = { id: string; nombre: string; guia: string; pide: string };
/** «guia» orienta al agente; «pide» le dice al abogado qué conviene contar. */
export const TIPOS_DOCUMENTO: TipoDocumento[] = [
  { id: "tutela", nombre: "Acción de tutela", guia: "Acción de tutela (artículo 86 de la Constitución y Decreto 2591 de 1991). Incluye hechos, derechos vulnerados, procedencia (legitimación, inmediatez y subsidiariedad), fundamentos, pretensiones, medida provisional si procede, pruebas, juramento de no haber presentado otra tutela por los mismos hechos y notificaciones.", pide: "Quién vulneró el derecho, cuándo, qué se pidió antes y qué daño hay hoy" },
  { id: "peticion", nombre: "Derecho de petición", guia: "Derecho de petición (artículo 23 de la Constitución y Ley 1755 de 2015). Incluye destinatario, identificación del peticionario, objeto, razones, peticiones concretas y numeradas, documentos y notificaciones.", pide: "Ante qué entidad, qué solicitas y por qué" },
  { id: "demanda", nombre: "Demanda", guia: "Demanda con los requisitos del Código General del Proceso o del estatuto procesal que corresponda a la jurisdicción. Incluye designación del juez, partes y apoderado, pretensiones, hechos numerados, juramento estimatorio si procede, fundamentos de derecho, cuantía y competencia, pruebas, anexos y notificaciones.", pide: "Tipo de proceso, partes, hechos en orden, pretensiones y cuantía" },
  { id: "contestacion", nombre: "Contestación de demanda", guia: "Contestación de demanda. Incluye pronunciamiento expreso sobre cada hecho y cada pretensión, excepciones previas y de mérito, fundamentos, pruebas y notificaciones.", pide: "Sube la demanda al caso y cuenta la versión de tu cliente" },
  { id: "contrato", nombre: "Contrato", guia: "Contrato conforme al derecho colombiano. Incluye comparecencia, consideraciones, definiciones si ayudan, objeto, obligaciones, precio y forma de pago, plazo, garantías, incumplimiento, protección de datos y confidencialidad si procede, solución de controversias y firmas.", pide: "Qué se contrata, entre quiénes, precio, plazo y riesgos que te preocupan" },
  { id: "recurso", nombre: "Recurso", guia: "Recurso contra una providencia o acto administrativo. Identifica la decisión recurrida, la procedencia y oportunidad, los reparos concretos, su sustentación y la petición.", pide: "Qué decisión recurres, su fecha de notificación y en qué se equivoca" },
  { id: "concepto", nombre: "Concepto jurídico", guia: "Concepto jurídico para el cliente. Incluye consulta, antecedentes, respuesta breve, análisis, riesgos y recomendaciones.", pide: "La pregunta del cliente y los hechos relevantes" },
  { id: "otro", nombre: "Otro documento", guia: "El documento que describe el abogado, con la estructura habitual en la práctica colombiana.", pide: "Qué documento necesitas y para qué" },
];
export const nombreDocumento = (id: string) => TIPOS_DOCUMENTO.find((t) => t.id === id)?.nombre ?? "Documento";

const TIPO_NORMA: Record<string, string> = { RESOLUCION: "Resolución", CODIGO: "Código", "ACTO LEGISLATIVO": "Acto legislativo", DIRECTIVA: "Directiva" };
export const nombreNorma = (tipo: string, numero: string, anio: number) => (numero === "CP" ? "Constitución Política" : `${TIPO_NORMA[tipo] ?? tipo[0] + tipo.slice(1).toLowerCase()} ${numero} de ${anio}`);

export const PLACEHOLDER = /\[COMPLETAR[^\]]*\]/g;
export const fecha = (d: Date | string, hora = false) =>
  new Intl.DateTimeFormat("es-CO", { dateStyle: "medium", ...(hora ? { timeStyle: "short" as const } : {}), timeZone: "America/Bogota" }).format(new Date(d));
