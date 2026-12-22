import pg from "pg";
import "../scripts/entorno";

/** Antes y después de las pruebas: retira las cuentas e2e-*@prueba.test y el límite de registros por hora que agotan. */
export default async function limpiar() {
  const db = new pg.Client({ connectionString: process.env.DATABASE_ADMIN_URL });
  await db.connect();
  await db.query(`delete from organization where id in (select "organizationId" from member m join "user" u on u.id=m."userId" where u.email like 'e2e-%@prueba.test')`);
  await db.query(`delete from "user" where email like 'e2e-%@prueba.test'`);
  await db.query(`delete from "rateLimit" where key like '%/sign-up/email%'`);
  await db.end();
}
