// Writes SQL that copies every word (built-in and your own) into the word
// tables. The app does not read these tables yet, so run it again to refresh.
//
//   node supabase/upload-words.mjs words.sql
//   npx supabase db query --remote --yes -f words.sql
//
// Your edits are read from the synced snapshot of the linked project, or from a
// JSON file of changes given as the second argument.
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { createServer } from "vite";

const [out, changesFile] = process.argv.slice(2);
if (!out) throw new Error("Usage: node supabase/upload-words.mjs <out.sql>");

function synced() {
  const output = execFileSync(
    "npx",
    [
      "supabase",
      "db",
      "query",
      "--remote",
      "--read-only",
      "--output-format",
      "json",
      // Without this the CLI wraps the rows when an agent runs it.
      "--agent",
      "no",
      "select coalesce(snapshot#>'{settings,0,changes}','[]'::jsonb) as changes from public.wordpop_state",
    ],
    { encoding: "utf8" },
  );
  const rows = JSON.parse(output);
  if (rows.length !== 1) throw new Error("Expected one synced account");
  return rows[0].changes;
}

const vite = await createServer({
  server: { middlewareMode: true, hmr: false },
  appType: "custom",
  logLevel: "error",
});
const core = await vite.ssrLoadModule("/src/domain/core.ts");
core.refresh(
  changesFile ? JSON.parse(readFileSync(changesFile, "utf8")) : synced(),
);
const rows = core.words.map((w) => ({
  key: w.id,
  headword: w.target,
  ipa: w.ipa ?? null,
  pos: w.type,
  cefr: w.cefr ?? null,
  definition: w.definition,
  zh: w.zhHint,
  aliases: w.aliases,
  category: w.topic,
  template: w.exampleTemplate,
  second: w.second || null,
  source: core.curated.has(w.id) ? "seed" : "user",
}));
await vite.close();

const json = JSON.stringify(rows);
if (json.includes("$words$") || json.includes("$upload$"))
  throw new Error("A word contains a reserved marker");

// One block, so it either applies completely or not at all.
writeFileSync(
  out,
  `do $upload$
declare
  me uuid := (select owner_id from public.wordpop_state);
  data jsonb := $words$${json}$words$;
begin
  if me is null then raise exception 'Sign in and sync first'; end if;
  create temporary table w on commit drop as
    select x.*,
      md5('entry:' || me || lower(x.headword))::uuid as entry_id,
      md5('sense:' || me || x.key)::uuid as sense_id
    from jsonb_to_recordset(data) as x(
      key text, headword text, ipa text, pos text, cefr text, definition text,
      zh text, aliases jsonb, category text, template text, second text,
      source text);

  -- One entry per spelling; a word with two meanings gets two senses.
  update public.entries set seed_key = null where owner_id = me;
  insert into public.entries (id, owner_id, headword, ipa, seed_key)
    select distinct on (entry_id) entry_id, me, headword,
      -- Both, when the meanings are said differently ("elaborate").
      (select string_agg(distinct x.ipa, ', ') from w x
        where x.entry_id = w.entry_id),
      key from w
    order by entry_id, key
    on conflict (id) do update set headword = excluded.headword,
      ipa = excluded.ipa, seed_key = excluded.seed_key,
      updated_at = now(), deleted_at = null;

  insert into public.senses
      (id, owner_id, entry_id, pos, cefr_estimate, definition_en, explanation_zh, aliases)
    select sense_id, me, entry_id, pos, cefr, definition, zh,
      array(select jsonb_array_elements_text(aliases)) from w
    on conflict (id) do update set entry_id = excluded.entry_id,
      pos = excluded.pos,
      cefr_estimate = excluded.cefr_estimate,
      definition_en = excluded.definition_en,
      explanation_zh = excluded.explanation_zh,
      aliases = excluded.aliases, updated_at = now(), deleted_at = null;

  create temporary table ex on commit drop as
    select md5('example' || e.n || ':' || me || w.key)::uuid as id,
      w.sense_id, e.template, w.source
    from w cross join lateral (values (1, w.template), (2, w.second)) e(n, template)
    where length(e.template) - length(replace(e.template, '___', '')) = 3;
  insert into public.examples (id, owner_id, sense_id, template, source)
    select id, me, sense_id, template, source from ex
    on conflict (id) do update set template = excluded.template,
      updated_at = now(), deleted_at = null;
  update public.examples set deleted_at = now(), updated_at = now()
    where owner_id = me and deleted_at is null and source in ('seed', 'user')
      and id not in (select id from ex);

  insert into public.categories (owner_id, name)
    select distinct me, category from w
    on conflict (owner_id, name) do update set updated_at = now(), deleted_at = null;
  update public.categories set deleted_at = now(), updated_at = now()
    where owner_id = me and deleted_at is null
      and name not in (select category from w);
  delete from public.sense_categories where owner_id = me;
  insert into public.sense_categories (owner_id, sense_id, category_id)
    select me, w.sense_id, c.id
    from w join public.categories c on c.owner_id = me and c.name = w.category;

  -- Words removed in the app since the last upload.
  update public.senses set deleted_at = now(), updated_at = now()
    where owner_id = me and deleted_at is null
      and id not in (select sense_id from w);
  update public.entries set deleted_at = now(), updated_at = now()
    where owner_id = me and deleted_at is null
      and id not in (select entry_id from w);
end
$upload$;
`,
);
console.log(
  `${rows.length} words (${rows.filter((r) => r.source === "user").length} of your own) → ${out}`,
);
