/** PostgreSQL real para desarrollo, sin instalar nada: los binarios vienen por npm. */
import EmbeddedPostgres from "embedded-postgres";
import { existsSync } from "node:fs";
import path from "node:path";

const dir = path.resolve(process.env.LEXIA_DB_DIR ?? ".datos/postgres");
const port = Number(process.env.LEXIA_DB_PORT ?? 5439);
const pg = new EmbeddedPostgres({
  databaseDir: dir,
  user: "postgres",
  password: "postgres",
  port,
  persistent: true,
  initdbFlags: ["--encoding=UTF8", "--locale=C"],
  onLog: () => {},
});

const nueva = !existsSync(path.join(dir, "PG_VERSION"));
if (nueva) await pg.initialise();
await pg.start();
if (nueva) await pg.createDatabase("lexia");
console.log(`PostgreSQL listo en localhost:${port} (datos en ${dir}). Ctrl+C para detener.`);

for (const s of ["SIGINT", "SIGTERM"] as const) {
  process.on(s, async () => {
    await pg.stop();
    process.exit(0);
  });
}
setInterval(() => {}, 1 << 30);
