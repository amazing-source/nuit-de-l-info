-- Filet de sécurité pour une équipe de 9 qui crée des tables à 3 h du matin :
-- toute nouvelle table du schéma public a la RLS activée d'office.
-- Sans politique, elle est donc inaccessible depuis le site (sûr par défaut) ;
-- on ouvre ensuite exactement ce qu'il faut avec des politiques (docs/BACKEND.md).

create schema if not exists private;

create or replace function private.enable_rls_on_new_tables()
returns event_trigger
language plpgsql
security definer
set search_path = pg_catalog
as $$
declare
  cmd record;
begin
  for cmd in
    select * from pg_event_trigger_ddl_commands()
    where command_tag in ('CREATE TABLE', 'CREATE TABLE AS', 'SELECT INTO')
      and object_type in ('table', 'partitioned table')
      and schema_name = 'public'
  loop
    execute format('alter table %s enable row level security', cmd.object_identity);
  end loop;
end;
$$;

drop event trigger if exists enable_rls_on_new_tables;
create event trigger enable_rls_on_new_tables
  on ddl_command_end
  when tag in ('CREATE TABLE', 'CREATE TABLE AS', 'SELECT INTO')
  execute function private.enable_rls_on_new_tables();
