import { exigir } from "./entorno";
import { migrar } from "./migraciones";

const aplicadas = await migrar(exigir("DATABASE_ADMIN_URL"), exigir("DATABASE_URL"));
console.log(aplicadas.length ? `Aplicadas: ${aplicadas.join(", ")}` : "La base ya está al día.");
