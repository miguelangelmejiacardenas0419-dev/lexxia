-- Lo que pidió el abogado, para poder reintentar la redacción si se interrumpe.
alter table borradores add column instrucciones text not null default '';
alter table borradores alter column version set default 0;
