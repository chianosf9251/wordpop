\set ON_ERROR_STOP on
\set QUIET on
insert into auth.users values
  ('00000000-0000-0000-0000-00000000000a'),
  ('00000000-0000-0000-0000-00000000000b');

-- Fails unless the statement is refused with the expected error class.
create function public.expect_error(statement text, state text) returns void
language plpgsql as $$
begin
  execute statement;
  raise exception 'allowed: %', statement;
exception when others then
  if sqlstate <> state then raise; end if;
end;
$$;
create function public.expect(ok boolean, what text) returns void
language plpgsql as $$
begin
  if ok is not true then raise exception 'failed: %', what; end if;
end;
$$;

set role authenticated;
set test.uid = '00000000-0000-0000-0000-00000000000a';
insert into entries (id, owner_id, headword) values
  ('10000000-0000-0000-0000-000000000001', auth.uid(), 'shrug');
insert into senses (id, owner_id, entry_id, pos, definition_en) values
  ('20000000-0000-0000-0000-000000000001', auth.uid(),
   '10000000-0000-0000-0000-000000000001', 'Verb', 'Raise your shoulders');
insert into learning_sessions (id, owner_id, mode, started_at) values
  ('30000000-0000-0000-0000-000000000001', auth.uid(), 'Daily', now());
insert into attempts (owner_id, sense_id, session_id, skill, outcome,
  scheduler_eligible, attempted_at, study_day, timezone) values
  (auth.uid(), '20000000-0000-0000-0000-000000000001',
   '30000000-0000-0000-0000-000000000001', 'recall', 'Target', true, now(),
   current_date, 'UTC');
select expect((select words = 1 from daily_stats), 'owner sees stats');

-- Attempts are append-only and nothing can be hard deleted.
select expect_error('update attempts set outcome = ''Miss''', '42501');
select expect_error('delete from attempts', '42501');
select expect_error('delete from entries', '42501');
select expect_error('insert into ai_usage (owner_id, feature, provider, model)
  values (auth.uid(), ''x'', ''x'', ''x'')', '42501');
select expect_error('insert into entries (owner_id, headword)
  values (auth.uid(), ''SHRUG'')', '23505');

-- An older edit arriving late is ignored; a newer one applies and is numbered.
create temp table before as select change_seq from entries;
update entries set headword = 'stale', updated_at = now() - interval '1 day';
select expect((select headword = 'shrug' from entries), 'stale write ignored');
update entries set headword = 'shrug it off', updated_at = now() + interval '1 s';
select expect((select e.change_seq > b.change_seq from entries e, before b),
  'new write numbered');

-- Another account sees nothing and cannot attach to these rows.
set test.uid = '00000000-0000-0000-0000-00000000000b';
select expect((select count(*) = 0 from entries), 'b reads no entries');
select expect((select count(*) = 0 from attempts), 'b reads no attempts');
select expect((select count(*) = 0 from daily_stats), 'b reads no stats');
update entries set headword = 'taken', updated_at = now() + interval '1 day';
select expect_error('insert into entries (owner_id, headword) values
  (''00000000-0000-0000-0000-00000000000a'', ''planted'')', '42501');
select expect_error('insert into senses (owner_id, entry_id, pos, definition_en)
  values (auth.uid(), ''10000000-0000-0000-0000-000000000001'', ''Verb'', ''x'')',
  '23503');

reset role;
select expect((select headword = 'shrug it off' from entries), 'b changed nothing');
set role anon;
select expect_error('select * from entries', '42501');
select expect_error('select * from daily_stats', '42501');
reset role;

-- Every public table has row-level security.
select expect((select bool_and(relrowsecurity) from pg_class c
  join pg_namespace n on n.oid = relnamespace
  where nspname = 'public' and relkind = 'r'), 'rls everywhere');
\echo policies ok
