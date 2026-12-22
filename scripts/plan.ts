/** Activa un plan cuando la firma paga: npm run plan -- correo@delpropietario.co firma */
import pg from "pg";
import { PLANES } from "../src/lib/planes";
import { exigir } from "./entorno";

const [correo, plan] = process.argv.slice(2);
if (!correo || !(plan in PLANES)) throw new Error(`Uso: npm run plan -- <correo del propietario> <${Object.keys(PLANES).join("|")}>`);
const db = new pg.Client({ connectionString: exigir("DATABASE_ADMIN_URL") });
await db.connect();
const { rows } = await db.query(
  `update firma_config f set plan=$2 from member m join "user" u on u.id=m."userId" join organization o on o.id=m."organizationId"
   where m."organizationId"=f.firma_id and m.role='owner' and lower(u.email)=lower($1) returning o.name`, [correo, plan]);
await db.end();
console.log(rows.length ? `${rows[0].name}: plan ${plan} activo.` : "Ese correo no es propietario de ninguna firma.");
process.exitCode = rows.length ? 0 : 1;
