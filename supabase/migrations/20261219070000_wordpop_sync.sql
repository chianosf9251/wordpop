-- Each account owns one revisioned study snapshot. The browser can only access its own row.
create table public.wordpop_state (
  owner_id uuid primary key references auth.users(id) on delete cascade,
  revision bigint not null default 1 check (revision > 0),
  snapshot jsonb not null check (
    jsonb_typeof(snapshot) = 'object' and snapshot->>'schemaVersion' = '1'
    and octet_length(snapshot::text) < 10000000
  ),
  updated_at timestamptz not null default now()
);

alter table public.wordpop_state enable row level security;
revoke all on public.wordpop_state from anon;
grant select, insert, update on public.wordpop_state to authenticated;
create policy "Read own Wordpop state" on public.wordpop_state
  for select to authenticated using ((select auth.uid()) = owner_id);
create policy "Insert own Wordpop state" on public.wordpop_state
  for insert to authenticated with check ((select auth.uid()) = owner_id);
create policy "Update own Wordpop state" on public.wordpop_state
  for update to authenticated using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);

create function public.wordpop_increment_revision() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.revision := old.revision + 1;
  new.updated_at := now();
  return new;
end;
$$;
create trigger wordpop_revision before update on public.wordpop_state
  for each row execute function public.wordpop_increment_revision();

-- The account owner can invoke this from the authenticated Supabase management
-- connector. Regular website clients use the RLS-protected snapshot instead.
create function public.wordpop_add_vocabulary(
  account_id uuid, category text, entries jsonb, shared_tags text[] default '{}'
) returns jsonb
language plpgsql set search_path = '' as $$
declare
  current_state jsonb;
  changes jsonb;
  item jsonb;
  target text;
  meaning text;
  word_type text;
  clue text;
  translation text;
  added integer := 0;
begin
  category := trim(category);
  if category is null or length(category) not between 1 and 120 then
    raise exception 'Category must contain 1–120 characters';
  end if;
  if jsonb_typeof(entries) is distinct from 'array' or jsonb_array_length(entries) > 500 then
    raise exception 'Supply an array of at most 500 vocabulary entries';
  end if;
  if exists (select 1 from unnest(shared_tags) tag where tag is null or length(trim(tag)) not between 1 and 120) then
    raise exception 'Invalid shared tag';
  end if;
  select snapshot into current_state from public.wordpop_state where owner_id = account_id for update;
  if not found then
    raise exception 'Sign in to Wordpop and initialize sync first';
  end if;
  changes := coalesce(current_state #> '{settings,0,changes}', '[]'::jsonb);
  for item in select value from jsonb_array_elements(entries) loop
    target := trim(item->>'target');
    meaning := trim(item->>'definition');
    word_type := coalesce(item->>'type','Other');
    clue := coalesce(item->>'exampleTemplate','Which word or expression fits the clue? ___');
    translation := item->>'zhHint';
    if target is null or length(target) not between 1 and 120
      or meaning is null or length(meaning) not between 1 and 1000
      or word_type not in ('Noun','Verb','Phrase','Adjective','Adverb','Other')
      or length(clue) > 500 or (length(clue) - length(replace(clue,'___',''))) <> 3
      or length(translation) > 300 then
      raise exception 'Invalid vocabulary entry: %', coalesce(target, '(missing target)');
    end if;
    if exists (select 1 from jsonb_array_elements(changes) c
      where lower(trim(c->>'target')) = lower(target)
        and lower(trim(c->>'definition')) = lower(meaning)
        and lower(trim(c->>'topic')) = lower(category)
        and coalesce(c->>'removed','false') = 'false') then
      continue;
    end if;
    changes := changes || jsonb_build_array(jsonb_build_object(
      'id', gen_random_uuid()::text, 'target',target, 'definition',meaning,
      'topic',category, 'type',word_type, 'exampleTemplate',clue,
      'zhHint',translation, 'aliases','[]'::jsonb,
      'tags',to_jsonb(coalesce(shared_tags,'{}'::text[])), 'removed',false
    ));
    added := added + 1;
  end loop;
  if added > 0 then
    update public.wordpop_state set snapshot = jsonb_set(current_state,'{settings,0,changes}',changes)
      where owner_id = account_id;
  end if;
  return jsonb_build_object('added',added,'duplicates',jsonb_array_length(entries)-added);
end;
$$;
revoke all on function public.wordpop_add_vocabulary(uuid,text,jsonb,text[]) from public, anon, authenticated;
grant execute on function public.wordpop_add_vocabulary(uuid,text,jsonb,text[]) to service_role;
