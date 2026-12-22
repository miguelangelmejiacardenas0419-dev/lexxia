-- Datos de cada firma. Todas las tablas llevan firma_id y Row Level Security forzado.
-- Las claves foráneas son compuestas (firma_id, id): impiden enlazar registros de otra firma.

create extension if not exists unaccent;

create function firma_actual() returns text language sql stable
  as $$ select nullif(current_setting('lexia.firma', true), '') $$;
create function usuario_actual() returns text language sql stable
  as $$ select nullif(current_setting('lexia.usuario', true), '') $$;

create table firma_config (
  firma_id        text primary key references organization(id) on delete cascade,
  plan            text not null default 'prueba' check (plan in ('prueba','independiente','firma')),
  prueba_hasta    timestamptz not null default now() + interval '14 days',
  busqueda_web    boolean not null default true,
  acepto_terminos timestamptz,
  creado_en       timestamptz not null default now()
);

create table casos (
  id             uuid primary key default gen_random_uuid(),
  firma_id       text not null references organization(id) on delete cascade,
  titulo         text not null check (length(titulo) between 1 and 200),
  area           text not null,
  radicado       text,
  cliente        text,
  contraparte    text,
  despacho       text,
  hechos         text not null default '',
  estado         text not null default 'activo' check (estado in ('activo','archivado')),
  creado_por     text references "user"(id) on delete set null,
  creado_en      timestamptz not null default now(),
  actualizado_en timestamptz not null default now(),
  unique (firma_id, id)
);
create index on casos (firma_id, estado, actualizado_en desc);

create table documentos (
  id         uuid primary key default gen_random_uuid(),
  firma_id   text not null,
  caso_id    uuid not null,
  nombre     text not null,
  mime       text not null,
  bytes      integer not null,
  sha256     text not null,
  contenido  bytea not null,
  estado     text not null check (estado in ('listo','sin_texto','error')),
  paginas    integer,
  subido_por text references "user"(id) on delete set null,
  creado_en  timestamptz not null default now(),
  unique (firma_id, id),
  unique (firma_id, caso_id, sha256),
  foreign key (firma_id, caso_id) references casos (firma_id, id) on delete cascade
);

create schema corpus;
create text search configuration corpus.es (copy = pg_catalog.spanish);
alter text search configuration corpus.es
  alter mapping for hword, hword_part, word with unaccent, spanish_stem;

create table fragmentos (
  id           bigint generated always as identity primary key,
  firma_id     text not null,
  caso_id      uuid not null,
  documento_id uuid not null,
  orden        integer not null,
  pagina       integer,
  texto        text not null,
  tsv          tsvector generated always as (to_tsvector('corpus.es'::regconfig, texto)) stored,
  foreign key (firma_id, documento_id) references documentos (firma_id, id) on delete cascade
);
create index on fragmentos using gin (tsv);
create index on fragmentos (documento_id, orden);

create table conversaciones (
  id             uuid primary key default gen_random_uuid(),
  firma_id       text not null references organization(id) on delete cascade,
  caso_id        uuid,
  tipo           text not null default 'consulta' check (tipo in ('consulta','analisis','redaccion')),
  titulo         text not null,
  busqueda_web   boolean not null default true,
  huella         text,
  ocupada_hasta  timestamptz,
  creado_por     text not null references "user"(id) on delete cascade,
  creado_en      timestamptz not null default now(),
  actualizado_en timestamptz not null default now(),
  unique (firma_id, id),
  foreign key (firma_id, caso_id) references casos (firma_id, id) on delete cascade
);
create index on conversaciones (firma_id, actualizado_en desc);

-- Un registro por turno. "api" guarda los mensajes exactos intercambiados con Claude, sin editar.
create table turnos (
  id              uuid primary key default gen_random_uuid(),
  firma_id        text not null,
  conversacion_id uuid not null,
  orden           integer not null,
  pregunta        text not null,
  segmentos       jsonb not null default '[]',
  verificacion    jsonb,
  api             jsonb not null default '[]',
  estado          text not null check (estado in ('completo','incompleto','error')),
  creado_en       timestamptz not null default now(),
  unique (conversacion_id, orden),
  foreign key (firma_id, conversacion_id) references conversaciones (firma_id, id) on delete cascade
);

create table fuentes (
  id              bigint generated always as identity primary key,
  firma_id        text not null,
  conversacion_id uuid not null,
  etiqueta        text not null,
  tipo            text not null check (tipo in ('norma','sentencia','documento','registro','web')),
  clave           text not null,
  titulo          text not null,
  url             text,
  bloques         jsonb not null,
  nota            text,
  creado_en       timestamptz not null default now(),
  unique (conversacion_id, etiqueta),
  foreign key (firma_id, conversacion_id) references conversaciones (firma_id, id) on delete cascade
);

create table analisis (
  id              uuid primary key default gen_random_uuid(),
  firma_id        text not null,
  caso_id         uuid not null,
  conversacion_id uuid not null,
  resultado       jsonb not null,
  verificacion    jsonb not null,
  creado_en       timestamptz not null default now(),
  foreign key (firma_id, caso_id) references casos (firma_id, id) on delete cascade,
  foreign key (firma_id, conversacion_id) references conversaciones (firma_id, id) on delete cascade
);

create table borradores (
  id              uuid primary key default gen_random_uuid(),
  firma_id        text not null references organization(id) on delete cascade,
  caso_id         uuid,
  conversacion_id uuid,
  tipo            text not null,
  titulo          text not null,
  contenido       text not null default '',
  verificacion    jsonb,
  resueltas       jsonb not null default '{}',
  estado          text not null default 'borrador' check (estado in ('borrador','aprobado')),
  version         integer not null default 1,
  creado_por      text references "user"(id) on delete set null,
  aprobado_por    text references "user"(id) on delete set null,
  aprobado_en     timestamptz,
  creado_en       timestamptz not null default now(),
  actualizado_en  timestamptz not null default now(),
  unique (firma_id, id),
  foreign key (firma_id, caso_id) references casos (firma_id, id) on delete cascade,
  foreign key (firma_id, conversacion_id) references conversaciones (firma_id, id)
    on delete set null (conversacion_id)
);
create index on borradores (firma_id, actualizado_en desc);

create table borrador_versiones (
  firma_id    text not null,
  borrador_id uuid not null,
  version     integer not null,
  contenido   text not null,
  origen      text not null check (origen in ('ia','persona')),
  autor_id    text references "user"(id) on delete set null,
  creado_en   timestamptz not null default now(),
  primary key (borrador_id, version),
  foreign key (firma_id, borrador_id) references borradores (firma_id, id) on delete cascade
);

create table uso (
  id              bigint generated always as identity primary key,
  firma_id        text not null references organization(id) on delete cascade,
  usuario_id      text references "user"(id) on delete set null,
  conversacion_id uuid,
  tipo            text not null,
  modelo          text not null,
  entrada         integer not null default 0,
  salida          integer not null default 0,
  cache_lectura   integer not null default 0,
  cache_escritura integer not null default 0,
  busquedas_web   integer not null default 0,
  costo_usd       numeric(10,5) not null default 0,
  creado_en       timestamptz not null default now()
);
create index on uso (firma_id, creado_en desc);

create table auditoria (
  id         bigint generated always as identity primary key,
  firma_id   text not null references organization(id) on delete cascade,
  usuario_id text,
  accion     text not null,
  entidad    text,
  entidad_id text,
  detalle    jsonb not null default '{}',
  creado_en  timestamptz not null default now()
);
create index on auditoria (firma_id, creado_en desc);

-- ── Corpus público ─────────────────────────────────────────────────────────

create table corpus.normas (
  id        bigint generated always as identity primary key,
  tipo      text not null,
  numero    text not null,
  anio      integer not null,
  entidad   text,
  materia   text,
  vigencia  text,
  articulos integer
);
create index on corpus.normas (tipo, numero, anio);

create table corpus.codigos (
  slug        text primary key,
  tipo        text not null,
  numero      text,
  anio        integer,
  nombre      text not null,
  corto       text not null,
  area        text not null,
  url         text not null,
  nota_version text not null,
  ingerido_en timestamptz not null default now()
);

create table corpus.articulos (
  id       bigint generated always as identity primary key,
  slug     text not null references corpus.codigos(slug) on delete cascade,
  numero   text not null,
  orden    integer not null,
  epigrafe text not null default '',
  bloques  text[] not null,
  estado   text not null default 'vigente' check (estado in ('vigente','derogado','inexequible')),
  url      text not null,
  tsv      tsvector,
  unique (slug, numero)
);
create index on corpus.articulos using gin (tsv);
create index on corpus.articulos (slug, orden);

create table corpus.sentencias (
  clave       text primary key,
  tipo        text not null,
  numero      integer not null,
  sufijo      text not null default '',
  anio        integer not null,
  fecha       date,
  magistrado  text,
  sala        text,
  proceso     text,
  expediente  text,
  tema        text,
  resumen     text,
  url         text not null,
  texto_en    timestamptz
);
create index on corpus.sentencias (anio desc, numero desc);

create table corpus.sentencia_parrafos (
  clave text not null references corpus.sentencias(clave) on delete cascade,
  orden integer not null,
  texto text not null,
  tsv   tsvector generated always as (to_tsvector('corpus.es'::regconfig, texto)) stored,
  primary key (clave, orden)
);
create index on corpus.sentencia_parrafos using gin (tsv);

create table corpus.ingestas (
  fuente      text primary key,
  descripcion text not null,
  filas       integer not null,
  terminado   timestamptz not null default now()
);

-- ── Aislamiento ────────────────────────────────────────────────────────────

do $$
declare t text;
begin
  foreach t in array array['firma_config','casos','documentos','fragmentos','conversaciones','turnos',
    'fuentes','analisis','borradores','borrador_versiones','uso','auditoria'] loop
    execute format('alter table %I enable row level security', t);
    execute format('alter table %I force row level security', t);
  end loop;
  foreach t in array array['firma_config','casos','documentos','fragmentos','analisis','borradores',
    'borrador_versiones','uso'] loop
    execute format('create policy firma on %I using (firma_id = firma_actual()) with check (firma_id = firma_actual())', t);
  end loop;
end $$;

-- Una consulta sin caso es privada de quien la hizo; dentro de un caso la ve la firma.
create policy firma on conversaciones
  using (firma_id = firma_actual() and (caso_id is not null or creado_por = usuario_actual()))
  with check (firma_id = firma_actual());
create policy firma on turnos
  using (firma_id = firma_actual() and exists (select 1 from conversaciones c where c.id = conversacion_id))
  with check (firma_id = firma_actual());
create policy firma on fuentes
  using (firma_id = firma_actual() and exists (select 1 from conversaciones c where c.id = conversacion_id))
  with check (firma_id = firma_actual());

-- La auditoría se escribe y se lee, pero la aplicación no puede modificarla ni borrarla.
create policy leer on auditoria for select using (firma_id = firma_actual());
create policy escribir on auditoria for insert with check (firma_id = firma_actual());

grant usage on schema public, corpus to lexia_app;
grant select, insert, update, delete on all tables in schema public to lexia_app;
revoke update, delete on auditoria, uso from lexia_app;
revoke all on _migraciones from lexia_app;
grant usage on all sequences in schema public to lexia_app;
grant select on all tables in schema corpus to lexia_app;
-- El texto de una sentencia se guarda la primera vez que alguien la consulta.
grant insert on corpus.sentencias, corpus.sentencia_parrafos to lexia_app;
grant update (tema, resumen, texto_en) on corpus.sentencias to lexia_app;
