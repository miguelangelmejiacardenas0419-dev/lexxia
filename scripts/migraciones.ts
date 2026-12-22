import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import pg from "pg";

export async function migrar(adminUrl: string, appUrl: string): Promise<string[]> {
  const db = new pg.Client({ connectionString: adminUrl });
  await db.connect();
  try {
    await db.query("select pg_advisory_lock(727401)");
    const app = new URL(appUrl);
    const existe = await db.query("select 1 from pg_roles where rolname = 'lexia_app'");
    const clave = db.escapeLiteral(decodeURIComponent(app.password));
    await db.query(`${existe.rowCount ? "alter" : "create"} role lexia_app login password ${clave} nosuperuser nobypassrls nocreatedb nocreaterole`);
    await db.query("create table if not exists _migraciones (nombre text primary key, aplicada timestamptz not null default now())");

    const dir = path.resolve("db/migraciones");
    const hechas = new Set((await db.query("select nombre from _migraciones")).rows.map((r) => r.nombre));
    const aplicadas: string[] = [];
    for (const f of (await readdir(dir)).filter((f) => f.endsWith(".sql")).sort()) {
      if (hechas.has(f)) continue;
      await db.query("begin");
      try {
        await db.query(await readFile(path.join(dir, f), "utf8"));
        await db.query("insert into _migraciones (nombre) values ($1)", [f]);
        await db.query("commit");
      } catch (e) {
        await db.query("rollback");
        throw new Error(`Falló la migración ${f}: ${(e as Error).message}`, { cause: e });
      }
      aplicadas.push(f);
    }
    return aplicadas;
  } finally {
    await db.end();
  }
}
