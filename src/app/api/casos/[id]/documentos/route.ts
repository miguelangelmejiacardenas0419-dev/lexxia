import { createHash } from "node:crypto";
import { z } from "zod";
import { conFirma } from "@/lib/db";
import { ErrorArchivo, extraer, MAX_ARCHIVO } from "@/lib/documentos";
import { auditar } from "@/lib/firma";
import { sesionApi } from "@/lib/sesion";

const mal = (mensaje: string, status = 400) => Response.json({ mensaje }, { status });

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const s = await sesionApi(req);
  if (s instanceof Response) return s;
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) return mal("El caso no existe.", 404);
  if (Number(req.headers.get("content-length") ?? 0) > MAX_ARCHIVO + 100_000) return mal("El archivo supera los 15 MB.", 413);
  const archivo = (await req.formData().catch(() => null))?.get("archivo");
  if (!(archivo instanceof File)) return mal("Elige un archivo.");
  if (!(await conFirma(s.ambito, (sql) => sql("select 1 from casos where id=$1", [id]))).length) return mal("El caso no existe.", 404);

  const b = Buffer.from(await archivo.arrayBuffer());
  const nombre = archivo.name.replace(/[\u0000-\u001f/\\]/g, "").slice(0, 200) || "documento";
  let x;
  try {
    x = await extraer(b, nombre);
  } catch (e) {
    if (e instanceof ErrorArchivo) return mal(e.message, 422);
    console.error("[documento]", e);
    return mal("No se pudo procesar el archivo.", 422);
  }
  const doc = await conFirma(s.ambito, async (sql) => {
    const [d] = await sql<{ id: string }>(
      `insert into documentos (firma_id,caso_id,nombre,mime,bytes,sha256,contenido,estado,paginas,subido_por) values (firma_actual(),$1,$2,$3,$4,$5,$6,$7,$8,$9)
       on conflict (firma_id,caso_id,sha256) do nothing returning id`,
      [id, nombre, x.mime, b.length, createHash("sha256").update(b).digest("hex"), b, x.estado, x.paginas, s.usuario.id]);
    if (!d) return null;
    if (x.fragmentos.length)
      await sql(
        `insert into fragmentos (firma_id,caso_id,documento_id,orden,pagina,texto) select firma_actual(),$1,$2,o-1,nullif(p,0),t from unnest($3::int[],$4::text[]) with ordinality u(p,t,o)`,
        [id, d.id, x.fragmentos.map((f) => f.pagina ?? 0), x.fragmentos.map((f) => f.texto)]);
    await sql("update casos set actualizado_en=now() where id=$1", [id]);
    await auditar(sql, { usuarioId: s.usuario.id, accion: "documento.subir", entidad: "caso", id, detalle: { nombre } });
    return d;
  });
  return doc ? Response.json({ id: doc.id, estado: x.estado }) : mal("Ese archivo ya está en el caso.", 409);
}
