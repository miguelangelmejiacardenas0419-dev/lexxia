import { z } from "zod";
import { conFirma } from "@/lib/db";
import { sesionApi } from "@/lib/sesion";

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const s = await sesionApi(req);
  if (s instanceof Response) return s;
  const { id } = await params;
  const [d] = z.uuid().safeParse(id).success ? await conFirma(s.ambito, (sql) => sql<{ nombre: string; mime: string; contenido: Buffer }>("select nombre,mime,contenido from documentos where id=$1", [id])) : [];
  if (!d) return new Response("No existe", { status: 404 });
  return new Response(new Uint8Array(d.contenido), {
    headers: { "Content-Type": d.mime, "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(d.nombre)}`, "Cache-Control": "private, no-store" },
  });
}
