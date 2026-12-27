-- Relational schema for Wordpop (docs/DATABASE.md). Additive: wordpop_state is
-- untouched, and nothing reads these tables until the sync migration ships.

create sequence public.wordpop_change_seq;

-- Numbers every write for the sync cursor, and ignores a write that is older
-- than the stored row, so the latest edit wins regardless of arrival order.
create function public.wordpop_touch() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and new.updated_at < old.updated_at then
    return null;
  end if;
  new.change_seq := nextval('public.wordpop_change_seq');
  return new;
end;
$$;

create table public.profiles (
  owner_id uuid not null references auth.users(id) on delete cascade,
  display_name text,
  timezone text not null default 'UTC',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  change_seq bigint not null default 0,
  deleted_at timestamptz,
  primary key (owner_id)
);
create index profiles_sync on public.profiles (owner_id, change_seq);
create trigger profiles_touch before insert or update on public.profiles
  for each row execute function public.wordpop_touch();

create table public.preferences (
  owner_id uuid not null references auth.users(id) on delete cascade,
  value jsonb not null check (jsonb_typeof(value) = 'object'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  change_seq bigint not null default 0,
  deleted_at timestamptz,
  primary key (owner_id)
);
create index preferences_sync on public.preferences (owner_id, change_seq);
create trigger preferences_touch before insert or update on public.preferences
  for each row execute function public.wordpop_touch();

create table public.entries (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  headword text not null check (length(headword) between 1 and 120),
  ipa text,
  seed_key text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  change_seq bigint not null default 0,
  deleted_at timestamptz,
  unique (owner_id, id),
  unique (owner_id, seed_key)
);
create index entries_sync on public.entries (owner_id, change_seq);
create trigger entries_touch before insert or update on public.entries
  for each row execute function public.wordpop_touch();

create table public.media_sources (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('text','srt','vtt','transcript')),
  title text not null,
  show text,
  season integer,
  episode integer,
  raw_text text not null,
  imported_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  change_seq bigint not null default 0,
  deleted_at timestamptz,
  unique (owner_id, id)
);
create index media_sources_sync on public.media_sources (owner_id, change_seq);
create trigger media_sources_touch before insert or update on public.media_sources
  for each row execute function public.wordpop_touch();

create table public.senses (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  entry_id uuid not null,
  pos text not null check (pos in ('Noun','Verb','Phrase','Adjective','Adverb','Other')),
  cefr_estimate text check (cefr_estimate in ('A1','A2','B1','B2','C1','C2')),
  definition_en text not null check (length(definition_en) between 1 and 1000),
  explanation_zh text,
  register text,
  usage_note text,
  common_mistakes text,
  collocations text[] not null default '{}',
  aliases text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  change_seq bigint not null default 0,
  deleted_at timestamptz,
  unique (owner_id, id),
  foreign key (owner_id, entry_id) references public.entries (owner_id, id)
);
create index senses_sync on public.senses (owner_id, change_seq);
create trigger senses_touch before insert or update on public.senses
  for each row execute function public.wordpop_touch();

create table public.examples (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  sense_id uuid not null,
  template text not null check (length(template) - length(replace(template, '___', '')) = 3),
  answer_form text,
  source text not null check (source in ('seed','ai','user')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  change_seq bigint not null default 0,
  deleted_at timestamptz,
  unique (owner_id, id),
  foreign key (owner_id, sense_id) references public.senses (owner_id, id)
);
create index examples_sync on public.examples (owner_id, change_seq);
create trigger examples_touch before insert or update on public.examples
  for each row execute function public.wordpop_touch();

create table public.sense_relations (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  from_sense_id uuid not null,
  to_sense_id uuid not null,
  kind text not null check (kind in ('synonym','antonym','confusable')),
  difference_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  change_seq bigint not null default 0,
  deleted_at timestamptz,
  unique (owner_id, id),
  foreign key (owner_id, from_sense_id) references public.senses (owner_id, id),
  foreign key (owner_id, to_sense_id) references public.senses (owner_id, id),
  unique (owner_id, from_sense_id, to_sense_id, kind),
  check (from_sense_id <> to_sense_id)
);
create index sense_relations_sync on public.sense_relations (owner_id, change_seq);
create trigger sense_relations_touch before insert or update on public.sense_relations
  for each row execute function public.wordpop_touch();

create table public.categories (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  change_seq bigint not null default 0,
  deleted_at timestamptz,
  unique (owner_id, id),
  unique (owner_id, name)
);
create index categories_sync on public.categories (owner_id, change_seq);
create trigger categories_touch before insert or update on public.categories
  for each row execute function public.wordpop_touch();

create table public.tags (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  change_seq bigint not null default 0,
  deleted_at timestamptz,
  unique (owner_id, id),
  unique (owner_id, name)
);
create index tags_sync on public.tags (owner_id, change_seq);
create trigger tags_touch before insert or update on public.tags
  for each row execute function public.wordpop_touch();

create table public.sense_categories (
  owner_id uuid not null references auth.users(id) on delete cascade,
  sense_id uuid not null,
  category_id uuid not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  change_seq bigint not null default 0,
  deleted_at timestamptz,
  foreign key (owner_id, sense_id) references public.senses (owner_id, id),
  foreign key (owner_id, category_id) references public.categories (owner_id, id),
  primary key (sense_id, category_id)
);
create index sense_categories_sync on public.sense_categories (owner_id, change_seq);
create trigger sense_categories_touch before insert or update on public.sense_categories
  for each row execute function public.wordpop_touch();

create table public.sense_tags (
  owner_id uuid not null references auth.users(id) on delete cascade,
  sense_id uuid not null,
  tag_id uuid not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  change_seq bigint not null default 0,
  deleted_at timestamptz,
  foreign key (owner_id, sense_id) references public.senses (owner_id, id),
  foreign key (owner_id, tag_id) references public.tags (owner_id, id),
  primary key (sense_id, tag_id)
);
create index sense_tags_sync on public.sense_tags (owner_id, change_seq);
create trigger sense_tags_touch before insert or update on public.sense_tags
  for each row execute function public.wordpop_touch();

create table public.media_assets (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  sense_id uuid not null,
  kind text not null check (kind in ('image','animation','audio','video')),
  path text not null,
  alt_text text not null,
  author text not null,
  license text not null,
  source text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  change_seq bigint not null default 0,
  deleted_at timestamptz,
  unique (owner_id, id),
  foreign key (owner_id, sense_id) references public.senses (owner_id, id)
);
create index media_assets_sync on public.media_assets (owner_id, change_seq);
create trigger media_assets_touch before insert or update on public.media_assets
  for each row execute function public.wordpop_touch();

create table public.user_senses (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  sense_id uuid not null,
  source_media_id uuid,
  favorite boolean not null default false,
  note text not null default '' check (length(note) <= 4000),
  my_example text,
  challenge boolean,
  ambiguous boolean not null default false,
  discovered_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  change_seq bigint not null default 0,
  deleted_at timestamptz,
  unique (owner_id, id),
  foreign key (owner_id, sense_id) references public.senses (owner_id, id),
  foreign key (owner_id, source_media_id) references public.media_sources (owner_id, id),
  unique (owner_id, sense_id)
);
create index user_senses_sync on public.user_senses (owner_id, change_seq);
create trigger user_senses_touch before insert or update on public.user_senses
  for each row execute function public.wordpop_touch();

create table public.schedules (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  sense_id uuid not null,
  skill text not null check (skill in ('recognition','recall','listening')),
  due_at timestamptz not null,
  stability double precision,
  difficulty double precision,
  state smallint not null check (state between 0 and 3),
  reps integer not null default 0,
  lapses integer not null default 0,
  last_review_at timestamptz,
  scheduler_version text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  change_seq bigint not null default 0,
  deleted_at timestamptz,
  unique (owner_id, id),
  foreign key (owner_id, sense_id) references public.senses (owner_id, id),
  unique (owner_id, sense_id, skill)
);
create index schedules_sync on public.schedules (owner_id, change_seq);
create trigger schedules_touch before insert or update on public.schedules
  for each row execute function public.wordpop_touch();

create table public.learning_sessions (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  mode text not null,
  started_at timestamptz not null,
  ended_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  change_seq bigint not null default 0,
  deleted_at timestamptz,
  unique (owner_id, id)
);
create index learning_sessions_sync on public.learning_sessions (owner_id, change_seq);
create trigger learning_sessions_touch before insert or update on public.learning_sessions
  for each row execute function public.wordpop_touch();

create table public.exercises (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  sense_id uuid not null,
  type text not null,
  skill text not null check (skill in ('recognition','recall','listening')),
  prompt jsonb not null,
  accepted text[] not null default '{}',
  generator text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  change_seq bigint not null default 0,
  deleted_at timestamptz,
  unique (owner_id, id),
  foreign key (owner_id, sense_id) references public.senses (owner_id, id)
);
create index exercises_sync on public.exercises (owner_id, change_seq);
create trigger exercises_touch before insert or update on public.exercises
  for each row execute function public.wordpop_touch();

create table public.attempts (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  sense_id uuid not null,
  session_id uuid not null,
  exercise_id uuid,
  skill text not null check (skill in ('recognition','recall','listening')),
  answer text,
  outcome text not null check (outcome in ('Target','Alternative','Assisted','Miss','Skip')),
  easy boolean not null default false,
  hints text[] not null default '{}',
  duration_ms integer,
  scheduler_eligible boolean not null,
  attempted_at timestamptz not null,
  study_day date not null,
  timezone text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  change_seq bigint not null default 0,
  unique (owner_id, id),
  foreign key (owner_id, sense_id) references public.senses (owner_id, id),
  foreign key (owner_id, session_id) references public.learning_sessions (owner_id, id),
  foreign key (owner_id, exercise_id) references public.exercises (owner_id, id)
);
create index attempts_sync on public.attempts (owner_id, change_seq);
create trigger attempts_touch before insert or update on public.attempts
  for each row execute function public.wordpop_touch();

create table public.ai_feedback (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  attempt_id uuid not null,
  verdict text not null check (verdict in ('ungrammatical','unnatural','natural','wrong_register')),
  issues jsonb not null default '[]',
  suggestions jsonb not null default '[]',
  model text not null,
  schema_version integer not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  change_seq bigint not null default 0,
  deleted_at timestamptz,
  unique (owner_id, id),
  foreign key (owner_id, attempt_id) references public.attempts (owner_id, id)
);
create index ai_feedback_sync on public.ai_feedback (owner_id, change_seq);
create trigger ai_feedback_touch before insert or update on public.ai_feedback
  for each row execute function public.wordpop_touch();

create table public.ai_usage (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  feature text not null,
  provider text not null,
  model text not null,
  input_tokens integer not null default 0,
  output_tokens integer not null default 0,
  audio_seconds numeric not null default 0,
  cost_usd numeric(10,6) not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  change_seq bigint not null default 0,
  unique (owner_id, id)
);
create index ai_usage_sync on public.ai_usage (owner_id, change_seq);
create trigger ai_usage_touch before insert or update on public.ai_usage
  for each row execute function public.wordpop_touch();

create table public.speaking_sessions (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  scenario text not null,
  transcript text,
  audio_path text,
  duration_ms integer,
  feedback jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  change_seq bigint not null default 0,
  deleted_at timestamptz,
  unique (owner_id, id)
);
create index speaking_sessions_sync on public.speaking_sessions (owner_id, change_seq);
create trigger speaking_sessions_touch before insert or update on public.speaking_sessions
  for each row execute function public.wordpop_touch();

create table public.media_occurrences (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  media_source_id uuid not null,
  sense_id uuid not null,
  start_ms integer,
  end_ms integer,
  context_line text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  change_seq bigint not null default 0,
  deleted_at timestamptz,
  unique (owner_id, id),
  foreign key (owner_id, media_source_id) references public.media_sources (owner_id, id),
  foreign key (owner_id, sense_id) references public.senses (owner_id, id)
);
create index media_occurrences_sync on public.media_occurrences (owner_id, change_seq);
create trigger media_occurrences_touch before insert or update on public.media_occurrences
  for each row execute function public.wordpop_touch();

create unique index entries_headword on public.entries (owner_id, lower(headword)) where deleted_at is null;
create index schedules_due on public.schedules (owner_id, due_at);
create index attempts_history on public.attempts (owner_id, sense_id, skill, attempted_at);

-- Deletes are soft (deleted_at), so no table grants delete to clients.
do $$
declare t text;
begin
  foreach t in array array['profiles', 'preferences', 'entries', 'media_sources', 'senses', 'examples', 'sense_relations', 'categories', 'tags', 'sense_categories', 'sense_tags', 'media_assets', 'user_senses', 'schedules', 'learning_sessions', 'exercises', 'attempts', 'ai_feedback', 'ai_usage', 'speaking_sessions', 'media_occurrences'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format('grant all on public.%I to service_role', t);
    execute format('create policy "Own rows: read" on public.%I for select to authenticated using ((select auth.uid()) = owner_id)', t);
    if t not in ('ai_usage') then
      execute format('grant insert on public.%I to authenticated', t);
      execute format('create policy "Own rows: add" on public.%I for insert to authenticated with check ((select auth.uid()) = owner_id)', t);
    end if;
    if t not in ('ai_usage', 'attempts') then
      execute format('grant update on public.%I to authenticated', t);
      execute format('create policy "Own rows: change" on public.%I for update to authenticated using ((select auth.uid()) = owner_id) with check ((select auth.uid()) = owner_id)', t);
    end if;
  end loop;
end;
$$;
grant usage on sequence public.wordpop_change_seq to authenticated, service_role;

-- security_invoker keeps the reader's row-level security on the view.
create view public.daily_stats with (security_invoker = true) as
  select owner_id, study_day, count(*) as attempts,
    count(distinct sense_id) filter (where outcome <> 'Skip') as words,
    coalesce(sum(duration_ms), 0) as duration_ms
  from public.attempts group by owner_id, study_day;
revoke all on public.daily_stats from anon, authenticated;
grant select on public.daily_stats to authenticated, service_role;
