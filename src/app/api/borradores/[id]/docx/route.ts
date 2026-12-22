import { z } from "zod";
import { conFirma } from "@/lib/db";
import { aWord } from "@/lib/docx";
import { auditar } from "@/lib/firma";
import { sesionApi } from "@/lib/sesion";

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const s = await sesionApi(req);
  if (s instanceof Response) return s;
  const { id } = await params;
  const [b] = z.uuid().safeParse(id).success
    ? await conFirma(s.ambito, async (sql) => {
        const r = await sql<{ titulo: string; contenido: string; estado: string; version: number }>("select titulo,contenido,estado,version from borradores where id=$1", [id]);
        if (r[0]) await auditar(sql, { usuarioId: s.usuario.id, accion: "borrador.descargar", entidad: "borrador", id, detalle: { version: r[0].version, estado: r[0].estado } });
        return r;
      })
    : [];
  if (!b) return new Response("No existe", { status: 404 });
  const nombre = `${b.titulo.replace(/[\\/:*?"<>|]/g, " ").trim()}${b.estado === "aprobado" ? "" : " (borrador)"}.docx`;
  return new Response(new Uint8Array(await aWord(b.contenido, b.titulo, b.estado === "aprobado")), {
    headers: { "Content-Type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document", "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(nombre)}`, "Cache-Control": "private, no-store" },
  });
}
