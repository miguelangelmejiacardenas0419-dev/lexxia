/** Imprime el SQL de las tablas de Better Auth. Útil al actualizar la librería o añadir un plugin. */
import { getMigrations } from "better-auth/db/migration";
import pg from "pg";
import { opcionesAuth } from "../src/lib/auth-opciones";
import { exigir } from "./entorno";

const pool = new pg.Pool({ connectionString: exigir("DATABASE_ADMIN_URL") });
const { compileMigrations } = await getMigrations({ ...opcionesAuth, database: pool });
console.log(await compileMigrations());
await pool.end();
