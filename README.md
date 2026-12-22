# LexIA

Asistente jurídico para abogados, especializado en derecho colombiano. Investiga, analiza casos, redacta
escritos y comprueba cada cita contra registros oficiales antes de que un abogado apruebe el resultado.

El diseño y sus motivos están en [docs/ARQUITECTURA.md](docs/ARQUITECTURA.md).

## Ponerlo en marcha

Requiere Node.js 22 o superior.

```bash
npm install
cp .env.example .env.local      # completa BETTER_AUTH_SECRET
npm run db                      # PostgreSQL local; déjalo abierto en otra terminal
npm run migrar
npm run ingesta:registros       # sentencias y normas de Datos Abiertos
npm run dev                     # http://localhost:3000
```

El agente necesita credenciales de la API de Claude:

```bash
ant auth login   # or set ANTHROPIC_API_KEY, ant CLI: https://platform.claude.com/docs/en/cli-sdks-libraries/cli/quickstart
```

Si usas `ant auth login`, añade `ANTHROPIC_PROFILE=default` a `.env.local`. En un servidor, usa
`ANTHROPIC_API_KEY`. Sin credenciales funciona todo menos el agente.

Para ver la interfaz completa sin credenciales ni costo, `npm run dev:simulado` sustituye a Claude por un
simulador. Sus respuestas son fijas y están marcadas como simuladas.

## Operación

| Tarea | Comando |
|---|---|
| Actualizar los registros oficiales | `npm run ingesta:registros` |
| Añadir el articulado de una norma | `npm run importar:norma -- --archivo … --tipo LEY --numero … --anio … --nombre … --url … --version …` |
| Activar un plan | `npm run plan -- correo@delpropietario.co firma` |

En producción, el servidor web recibe solo `DATABASE_URL` (rol `lexia_app`). `DATABASE_ADMIN_URL` es para
migraciones, ingesta y planes. Cambia las contraseñas locales y configura `SMTP_URL`: con correo activo,
las cuentas deben verificarse.

## Pruebas

```bash
npm test          # unidad, aislamiento entre firmas y agente (requiere `npm run db`)
npm run e2e       # recorrido completo en Edge; LEXIA_NAVEGADOR=chrome para usar Chrome
npm run tipos
npm run lint
```

Las pruebas usan un Claude simulado: comprueban el programa, no la calidad jurídica de las respuestas.

## Datos

Registros de la Corte Constitucional y de SUIN-Juriscol publicados en datos.gov.co con licencia
[CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/deed.es).
