import "server-only";
import pg from "pg";

// numeric y bigint llegan como texto por defecto; aquí nunca superan el rango seguro.
pg.types.setTypeParser(pg.types.builtins.NUMERIC, Number);
pg.types.setTypeParser(pg.types.builtins.INT8, Number);

const global_ = globalThis as unknown as { lexiaPool?: pg.Pool };

export const pool = (global_.lexiaPool ??= new pg.Pool({
  connectionString: process.env.DATABASE_URL,
  max: Number(process.env.DATABASE_POOL_MAX ?? 10),
  idleTimeoutMillis: 30_000,
}));

export type Sql = {
  <T = Record<string, unknown>>(texto: string, valores?: unknown[]): Promise<T[]>;
};
export type Ambito = { firmaId: string; usuarioId: string };

/**
 * Única vía para leer o escribir datos de una firma. Fija la firma y el usuario en la transacción, y
 * las políticas RLS de la base hacen el resto: fuera de aquí esas tablas devuelven cero filas.
 */
export async function conFirma<T>(ambito: Ambito, fn: (sql: Sql) => Promise<T>): Promise<T> {
  if (!ambito.firmaId) throw new Error("conFirma requiere una firma activa");
  const c = await pool.connect();
  try {
    await c.query("begin");
    await c.query("select set_config('lexia.firma', $1, true), set_config('lexia.usuario', $2, true)", [ambito.firmaId, ambito.usuarioId]);
    const r = await fn(async (texto, valores) => (await c.query(texto, valores)).rows as never);
    await c.query("commit");
    return r;
  } catch (e) {
    await c.query("rollback").catch(() => {});
    throw e;
  } finally {
    c.release();
  }
}

/** Corpus público: normas y sentencias, sin datos de ninguna firma. */
export const corpus: Sql = async (texto, valores) => (await pool.query(texto, valores)).rows as never;
