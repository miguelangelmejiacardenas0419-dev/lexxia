# Arquitectura de LexIA

## El problema que decide el diseño

Un abogado que presenta una sentencia inexistente se expone a una sanción disciplinaria. Por eso la
arquitectura parte de una regla: **el modelo no es una fuente**. Toda referencia jurídica que llega a
la pantalla debe apuntar a un texto que LexIA recuperó, y un programa que no usa IA lo comprueba.

## Vista general

```
Navegador ── Next.js (App Router, un solo despliegue)
               ├─ Páginas y API         sesión, permisos, cuotas, auditoría
               ├─ Agente jurídico       bucle propio sobre la Messages API de Claude
               │    ├─ herramientas     normativa · jurisprudencia · expediente · web oficial
               │    └─ verificador      determinista, sin IA
               └─ PostgreSQL            datos por firma (RLS) + corpus público
                         ▲
                         └── ingesta    Datos Abiertos · normas importadas
```

## Decisiones

| Decisión | Elección | Motivo | Alternativa descartada |
|---|---|---|---|
| Aplicación | Next.js, monolito modular | Un equipo pequeño despliega y depura una sola pieza | Microservicios: coste operativo sin beneficio en esta etapa |
| Base de datos | PostgreSQL con SQL directo | RLS, búsqueda en español y transacciones en el mismo motor | ORM: oculta el `SET LOCAL` del que depende el aislamiento |
| Aislamiento | Row Level Security por firma, forzado | Un `WHERE` olvidado devuelve cero filas, no el expediente de otra firma | Filtrar solo en la aplicación |
| Autenticación | Better Auth en la propia base | Las identidades no salen a un tercero; incluye organizaciones y roles | Construirla a mano |
| Agente | Messages API con bucle propio | Hay que interceptar cada fuente y verificar cada respuesta antes de guardarla | Managed Agents: conserva el historial de sesión en el proveedor, está en beta y no entrega citas en sus mensajes |
| Citas | Bloques `search_result` con citas nativas | La API devuelve el pasaje exacto citado; el modelo no puede redactarlo | Pedir al modelo que escriba «[1]» |
| Búsqueda | Texto completo en español + acceso exacto por artículo | En derecho se busca por número y por término técnico; no añade otro proveedor | Vectores: siguiente paso, cuando haya consultas reales para medir la mejora |
| Archivos | En PostgreSQL, límite de 15 MB | Heredan el RLS y las copias de seguridad | S3: conviene al superar unos cientos de GB |

## Cómo se evita inventar referencias

Son cuatro barreras independientes:

1. **Recuperación obligatoria.** El agente consulta fuentes mediante herramientas. Cada resultado entra
   en un registro de la conversación con identificador `F1`, `F2`…
2. **Citas nativas.** Claude cita bloques concretos. LexIA descarta toda cita cuyo identificador no
   esté en el registro.
3. **Verificador determinista.** Extrae del texto final cada ley, decreto, artículo y sentencia, y los
   clasifica:

   | Estado | Significado |
   |---|---|
   | Consultada | El agente leyó ese texto en esta conversación |
   | Respaldada | Aparece citada dentro de una fuente que el agente sí leyó |
   | Existe | Figura en un registro oficial, pero no se leyó su contenido |
   | Artículo dudoso | La norma existe, pero no se le conoce un artículo con ese número |
   | No vigente | Existe, y el registro la marca como derogada o sin vigencia |
   | No encontrada | El registro cubre ese tipo de norma y no la contiene |
   | Sin cobertura | LexIA no tiene registro para comprobarla (p. ej. Corte Suprema) |

4. **Corrección y revisión humana.** Si hay referencias no encontradas, el agente recibe la lista y
   corrige una vez. Lo que persista queda marcado. Un borrador no se aprueba mientras tenga
   referencias sin resolver, y solo una persona puede aprobarlo.

### Lo que esto no garantiza

- Que la **interpretación** de una fuente real sea correcta. Eso lo decide el abogado.
- Cobertura de la **Corte Suprema y el Consejo de Estado**: no publican un registro abierto completo.
  Se buscan en sus sitios oficiales y se muestran como «sin cobertura» si no se pueden comprobar.
- Vigencia al minuto: depende de la última ingesta, cuya fecha se muestra en la biblioteca.

## Corpus

| Fuente | Contenido | Uso |
|---|---|---|
| Datos Abiertos `v2k4-2t8s` | Todas las sentencias de la Corte Constitucional | Comprobar existencia, magistrado, fecha |
| Datos Abiertos `fiev-nid6` (SUIN-Juriscol) | Leyes, decretos y resoluciones con vigencia | Comprobar existencia y vigencia |
| Normas importadas por el operador | Texto por artículo (`npm run importar:norma`). Empieza vacío | Leer y citar |
| Sitios oficiales | Búsqueda web limitada a dominios oficiales | Leer y citar lo que no está en la biblioteca |
| Relatoría de la Corte Constitucional | Texto de cada sentencia, bajo demanda | Leer y citar |

### Por qué la biblioteca de artículos empieza vacía

Las leyes son de libre reproducción (artículo 41 de la Ley 23 de 1982), pero las compilaciones en línea
tienen condiciones propias. Las de la Secretaría del Senado y del Gestor Normativo de Función Pública
no permiten este uso, así que LexIA no copia de ellas. Hay dos caminos: pedir autorización escrita, o
importar textos que se tenga derecho a usar, como el Diario Oficial. Conviene que un abogado confirme
esta lectura.

Los dos conjuntos de Datos Abiertos tienen licencia CC BY-SA 4.0: hay que atribuirlos, y si se
redistribuye una versión modificada de los datos, hacerlo con la misma licencia.

## Seguridad

- La aplicación se conecta con un rol sin privilegios (`lexia_app`) sujeto a RLS. Las migraciones y la
  ingesta usan otro.
- Los documentos de un expediente son datos no confiables: pueden traer instrucciones ocultas. Las
  herramientas del agente **solo leen**, y solo de la firma y el caso activos.
- La búsqueda web se limita a dominios oficiales y se puede desactivar por firma, porque las consultas
  salen a un buscador.
- Registro de auditoría de solo inserción.
- Las consultas simultáneas se limitan por persona y se cuentan contra el plan bajo un bloqueo por firma.

## Límites conocidos del MVP

- **Detener una respuesta** funciona con una sola instancia del servidor. Con varias hace falta un aviso
  compartido, por ejemplo `LISTEN/NOTIFY` de PostgreSQL.
- **Cobro**: no hay pasarela. El plan se activa con `npm run plan`.
- **PDF escaneados**: se detectan y se avisa, pero no se reconoce su texto.

## Datos personales

LexIA trata datos sensibles de terceros. Antes de vender hay que resolver con un abogado: política de
tratamiento (Ley 1581 de 2012), contrato de transmisión con los proveedores y autorización para
tratar datos fuera de Colombia. Claude Opus 5.6 exige retención de 30 días en Anthropic; si un cliente
requiere retención cero, se cambia `LEXIA_MODEL` a `claude-opus-5-5` y se contrata esa modalidad.
