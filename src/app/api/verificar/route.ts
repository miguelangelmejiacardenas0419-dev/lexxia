import { corpus } from "@/lib/db";
import { verificarTexto } from "@/lib/corpus/verificador";
import { ErrorArchivo, extraer, MAX_ARCHIVO } from "@/lib/documentos";
import { sesionApi } from "@/lib/sesion";

const mal = (mensaje: string, status = 400) => Response.json({ mensaje }, { status });

/** Comprueba las citas de cualquier texto o archivo. No usa IA, no consume el plan y no guarda nada. */
export async function POST(req: Request) {
  const s = await sesionApi(req);
  if (s instanceof Response) return s;
  if (Number(req.headers.get("content-length") ?? 0) > MAX_ARCHIVO + 100_000) return mal("El archivo supera los 15 MB.", 413);
  const d = await req.formData().catch(() => null);
  const archivo = d?.get("archivo");
  let texto = String(d?.get("texto") ?? "").trim();
  if (archivo instanceof File && archivo.size) {
    try {
      const x = await extraer(Buffer.from(await archivo.arrayBuffer()), archivo.name);
      if (x.estado === "sin_texto") return mal("El archivo es una imagen escaneada: no tiene texto que comprobar.", 422);
      texto = x.fragmentos.map((f) => f.texto).join("\n\n");
    } catch (e) {
      return mal(e instanceof ErrorArchivo ? e.message : "No se pudo leer el archivo.", 422);
    }
  }
  if (!texto) return mal("Pega un texto o elige un archivo.");
  if (texto.length > 600_000) return mal("El texto es demasiado largo. Compruébalo por partes.", 413);
  return Response.json({ texto, verificacion: await verificarTexto(corpus, texto) });
}
