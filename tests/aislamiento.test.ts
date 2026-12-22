import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { conFirma, pool, type Ambito } from "@/lib/db";
import { admin, crearFirma, limpiarFirmas } from "./base";

let a: Ambito, b: Ambito, casoA: string, casoB: string;
const nuevoCaso = (x: Ambito, titulo: string) =>
  conFirma(x, async (sql) => (await sql<{ id: string }>("insert into casos (firma_id,titulo,area) values (firma_actual(),$1,'Civil') returning id", [titulo]))[0].id);

beforeAll(async () => {
  [a, b] = await Promise.all([crearFirma("Firma A"), crearFirma("Firma B")]);
  [casoA, casoB] = [await nuevoCaso(a, "Caso de A"), await nuevoCaso(b, "Caso de B")];
});
afterAll(async () => {
  await limpiarFirmas();
  await pool.end();
});

describe("aislamiento entre firmas", () => {
  it("la aplicación se conecta con un rol sin privilegios", async () => {
    const { rows } = await pool.query("select rolsuper, rolbypassrls from pg_roles where rolname = current_user");
    expect(rows[0]).toEqual({ rolsuper: false, rolbypassrls: false });
  });
  it("toda tabla con firma_id tiene RLS forzado", async () => {
    const { rows } = await admin.query(`select c.relname from pg_class c join pg_attribute t on t.attrelid=c.oid and t.attname='firma_id'
      where c.relkind='r' and c.relnamespace='public'::regnamespace and not (c.relrowsecurity and c.relforcerowsecurity)`);
    expect(rows).toEqual([]);
  });
  it("sin firma activa no se ve ni una fila", async () => {
    expect((await pool.query("select * from casos")).rows).toEqual([]);
  });
  it("cada firma ve solo lo suyo", async () => {
    expect(await conFirma(a, (sql) => sql("select titulo from casos"))).toEqual([{ titulo: "Caso de A" }]);
    expect(await conFirma(b, (sql) => sql("select id from casos where id=$1", [casoA]))).toEqual([]);
  });
  it("no puede modificar ni borrar un caso ajeno", async () => {
    expect(await conFirma(b, (sql) => sql("update casos set titulo='x' where id=$1 returning id", [casoA]))).toEqual([]);
    expect(await conFirma(b, (sql) => sql("delete from casos where id=$1 returning id", [casoA]))).toEqual([]);
  });
  it("no puede crear registros a nombre de otra firma", async () => {
    await expect(conFirma(b, (sql) => sql("insert into casos (firma_id,titulo,area) values ($1,'intruso','Civil')", [a.firmaId]))).rejects.toThrow(/row-level security/);
  });
  it("no puede colgar una conversación de un caso ajeno", async () => {
    await expect(conFirma(a, (sql) => sql("insert into conversaciones (firma_id,caso_id,titulo,creado_por) values (firma_actual(),$1,'x',$2)", [casoB, a.usuarioId]))).rejects.toThrow(/foreign key/);
  });
  it("una consulta sin caso es privada de su autor aun dentro de la firma", async () => {
    const [c] = await conFirma(a, (sql) => sql<{ id: string }>("insert into conversaciones (firma_id,titulo,creado_por) values (firma_actual(),'privada',$1) returning id", [a.usuarioId]));
    const colega = { firmaId: a.firmaId, usuarioId: b.usuarioId };
    expect(await conFirma(colega, (sql) => sql("select id from conversaciones where id=$1", [c.id]))).toEqual([]);
  });
  it("la auditoría y el consumo no se pueden alterar", async () => {
    await conFirma(a, (sql) => sql("insert into auditoria (firma_id,accion) values (firma_actual(),'prueba')"));
    for (const orden of ["update auditoria set accion='x'", "delete from auditoria", "delete from uso"])
      await expect(conFirma(a, (sql) => sql(orden))).rejects.toThrow(/permission denied/);
  });
  it("la firma activa no sobrevive en la conexión después de la transacción", async () => {
    await conFirma(a, (sql) => sql("select 1"));
    for (let i = 0; i < 12; i++) expect((await pool.query("select nullif(current_setting('lexia.firma', true),'') f")).rows[0].f).toBeNull();
  });
});
