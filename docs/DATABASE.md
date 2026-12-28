# Database design

Status: the schema migration is written (`supabase/migrations/20261226000000_wordpop_relational.sql`) and passes `npm run test:db` on local Postgres. It was applied to the Supabase project `ovxqtkmqtbwffdjkyeto` on 2026-12-28; its word tables (`entries`, `senses`, `examples`, `categories`) hold a copy of every word, made by `supabase/upload-words.mjs`; rerun it to refresh. The app does not read them, and the rest of data migration (1.4) is not written.

## Conventions

UUID primary keys. Every table has `owner_id`, `created_at`, `updated_at`; editable tables also have `deleted_at`. `change_seq` (server-assigned) drives sync. One policy shape everywhere: `owner_id = auth.uid()`.

Content and progress stay in separate tables. With one user both are owned, but content can be re-seeded without touching progress.

## Content

| Table | Key columns | Constraints |
|---|---|---|
| `entries` | headword, ipa, seed_key | unique (owner_id, lower(headword)) |
| `senses` | entry_id, pos, cefr_estimate, definition_en, explanation_zh, register, usage_note, common_mistakes, collocations text[] | FK entry_id |
| `examples` | sense_id, template (one `___`), answer_form, source (`seed`/`ai`/`user`) | FK sense_id |
| `sense_relations` | from_sense_id, to_sense_id, kind (`synonym`/`antonym`/`confusable`), difference_note | unique (from, to, kind) |
| `categories` | name | unique (owner_id, name) |
| `sense_categories` | sense_id, category_id | PK both |
| `tags` | name | unique (owner_id, name) |
| `sense_tags` | sense_id, tag_id | PK both |
| `media_assets` | sense_id, kind, path, alt_text, author, license, source | license required |

## Learning

| Table | Key columns | Notes |
|---|---|---|
| `user_senses` | sense_id, status, favorite, note, discovered_at, source_media_id | unique (owner_id, sense_id) |
| `schedules` | sense_id, skill, due_at, stability, difficulty, state, reps, lapses, last_review_at, scheduler_version | unique (owner_id, sense_id, skill); index (owner_id, due_at); rebuildable |
| `learning_sessions` | mode, started_at, ended_at | |
| `exercises` | sense_id, type, skill, prompt jsonb, accepted text[], generator | reusable definitions |
| `attempts` | session_id, exercise_id, sense_id, skill, answer, outcome, rating, hints text[], duration_ms, attempted_at | append-only; index (owner_id, sense_id, skill, attempted_at) |

`daily_stats` is a view over `attempts`, grouped by the user's local study day.

## AI, speaking and media

| Table | Key columns |
|---|---|
| `ai_feedback` | attempt_id, verdict, issues jsonb, suggestions jsonb, model, schema_version |
| `ai_usage` | feature, provider, model, input_tokens, output_tokens, audio_seconds, cost_usd |
| `speaking_sessions` | scenario, transcript, audio_path (optional), duration_ms, feedback jsonb |
| `media_sources` | kind, title, show, season, episode, raw_text, imported_at |
| `media_occurrences` | media_source_id, sense_id, start_ms, end_ms, context_line |

`profiles` holds display name and study timezone. `preferences` holds one JSON document validated with Zod.

## Relationships

```
entries 1─* senses 1─* examples
                  1─* media_assets
                  *─* categories, tags, senses (relations)
                  1─1 user_senses
                  1─* schedules (one per skill)
                  1─* exercises 1─* attempts 1─0..1 ai_feedback
media_sources 1─* media_occurrences *─1 senses
learning_sessions 1─* attempts
```

## Migrating existing data

1. Export a JSON backup from every device.
2. Add the new tables next to `wordpop_state`. Drop nothing.
3. Import: word changes → entries and senses; notebook → `user_senses`; attempts → `attempts` with skill `recall`; schedules rebuilt by replay.
4. Keep the original IDs (`wp001`, `hc001`) as `seed_key`.
5. Compare attempt, note and custom-word counts before switching the app over.
6. Keep the old table read-only until you approve removing it.

The GPT function `wordpop_add_vocabulary` writes into the snapshot, so it must be rewritten for the new tables at the same step.

The notebook entry’s `plan` field (the changes to status and review date made by hand) has no column in the relational schema yet. Add one before moving live data (milestone 1.4).
