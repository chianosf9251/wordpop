# Roadmap and checklist

Sizes are relative: S, M, L. Each milestone ends with format check, type check, tests, a browser check, doc updates and a summary.

## Phase 0: planning
- [x] Review the reference landing page and existing repository
- [x] Draft the planning documents
- [x] Owner approval

## Before Phase 1
- [x] Commit the local-only Reset fix — S
- [x] Disable new signups in Supabase (owner) — S

## Phase 1: functional MVP

| # | Milestone | Size | Done when |
|---|---|---|---|
| 1.1 ✅ | Split `main.tsx` into `app/`, `features/`, `domain/`, `data/` with no behaviour change | M | existing tests pass |
| 1.2 ✅ | FSRS with recognition and recall, replayed from attempts | M | same log gives same schedule |
| 1.3 ✅ | New schema, migrations, row-level security | L | policy tests reject another user |
| 1.4 | Row-level sync and data migration | L | counts match; two devices converge offline and online |
| 1.5 ✅ | Exercise interface and four exercise types | M | no answer leaks before an attempt |
| 1.6 ✅ | Design tokens, navigation, Home | M | keyboard and mobile checks pass |
| 1.7 ✅ | Notebook filters, status, CSV and JSON | M | export then import round-trips |
| 1.8 ✅ | PWA and offline load | S | airplane-mode test passes |
| 1.9 ◐ | Content: richer fields, about 200 new entries, reviewed in batches | L | validator passes; owner spot-check |

### Open items in Phase 1
- 1.4: not started. It moves the app onto the new tables, so it needs a backup from every device first, and a column for the hand-set `plan`.
- 1.9: 270 entries added and machine-checked; **owner spot-check** of definitions, Chinese hints, pronunciation and levels is pending. The older 287 entries have drafted pronunciation, also unchecked, and no level.
- 1.6: navigation does not hide during a session.
- 1.8: checked in desktop Chrome only, not on an iPhone.

## Added on request, outside the phases
- [x] Quilt-fort look and top navigation
- [x] Reading room: three public-domain books with word meanings
- [x] Scripted conversations for every built-in word, with read-aloud and finished marks
- [x] Learn: Words and Conversations tabs, part-of-day filter, conversation search
- [x] Notebook: pages of 25, sortable columns, state colours, bulk actions, date added
- [x] Status and next review set by hand; daily targets for new words and reviews
- [x] Progress: new words and reviews per day, counted as the daily targets are
- [x] Original drawings in place of the two photographs
- [x] New Supabase project, with a copy of every word in the word tables
- [x] Drafted pronunciation for the words that had none
- [ ] Owner spot-check of the drafted pronunciation
- [ ] Owner review of the AI-drafted scenes and book glossary
- [ ] Check speech and layout in Safari and on an iPhone

## Found in review, 2026-12-28, all fixed
- [x] `upload-words.mjs` cannot parse the CLI's output in an ordinary terminal
- [x] `words.sql` is not git-ignored
- [x] Saving an edit to a built-in word freezes its drafted pronunciation in your synced changes
- [x] Uploading again leaves old examples, category links and categories in the tables
- [x] Changing only a word's capitals drops its pronunciation
- [x] CSV export and import leave out pronunciation
- [x] The stress in "give someone a heads-up" is wrong

## Phase 2: AI
- [ ] Edge Function, adapters, owner check, spend cap — M
- [ ] AI-drafted entries with review — M
- [ ] Sentence evaluation and rewrite, with a fixed test set — M
- [ ] Explanations, similar words, personalised exercises — M
- [ ] Tutor conversation (open-ended; today's conversations are scripted) — M

## Phase 3: speaking and media
- [ ] Listening exercises — S
- [ ] Recording, transcription, speaking feedback — L
- [ ] SRT, VTT and text import — M
- [ ] Expression extraction, preparation and review modes — M

## Phase 4: refinement
- [ ] Recurring-mistake and confusion analytics — M
- [ ] Charts and heatmap — S
- [ ] Fit FSRS parameters once there is enough history — S
- [ ] Personalised daily plan — M
- [ ] Accessibility and performance pass (main bundle is about 1 MB; load word lists separately) — M

## Order note

1.2 comes before 1.3 so FSRS can be tried on the current storage. If usefulness matters more than the rebuild, 1.5 can also move ahead of 1.3.
