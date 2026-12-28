# Wordpop

A personal English active-recall app for one user. React, strict TypeScript, Vite, Dexie, Supabase. Served from GitHub Pages under `/wordpop/`.

## Read first
- `README.md`: how the app behaves today
- `docs/PRD.md`, `docs/ROADMAP.md`: scope and checklist
- `docs/ARCHITECTURE.md`, `DATABASE.md`, `LEARNING_ENGINE.md`, `AI_INTEGRATION.md`, `DESIGN_SYSTEM.md`

Phase 0 is approved. Work through `docs/ROADMAP.md` one milestone at a time.

## Layout
`src/app` shell, `src/features` screens, `src/ui` shared components, `src/domain` pure logic (no React, Dexie or Supabase), `src/data` storage and sync, `src/content` seed words, `supabase` migrations, hosted settings and the word-table upload.

## Status
Phase 1 is built except 1.4 (moving live data to the new tables). Built on request outside the phases: the reading room (`features/read`) and scripted conversations (`features/talk`, the second tab of Learn). Both migrations are applied to the Supabase project `ovxqtkmqtbwffdjkyeto`; the app still syncs one snapshot. The word tables hold a copy made by `supabase/upload-words.mjs`, which the app does not read. Entries in `expansion.json` are AI-drafted and await the owner's review.

## Words
The owner wants everyday conversation practice around daily life: kitchen, laundry, apartment repairs, campus, research and lab talk, errands, restaurants, transit, travel, clothing and devices. Favor whole phrases people say over rare single words. Reuse the existing topic names.

For each new entry in `expansion.json`:
- Put `___` where the target fits exactly as written. No sentence that needs "my" for a "your" phrase.
- Match the part of speech: a `Verb` entry is not used as a noun.
- Keep the target out of its own definition, Chinese hint and clue.
- Give conversation phrases `aliases` for other natural wordings. Each must fit the same `___`.
- Never reuse or renumber an ID, and never repeat a word across the three files.
- Update the word counts in `README.md` and the two browser tests.

A new word in `catalog.v1.json` or `series.json` also needs its pronunciation in `ipa.json`.

## Supabase
- Schema changes are new migrations (`npx supabase migration new <name>`); hosted settings go in `supabase/config.toml`.
- Before anything reaches the hosted project, say in plain terms what will change and wait for approval.
- New sign-ups stay off.

## Conversations
`src/content/conversations.json` holds the scenes; `src/domain/conversation.ts` parses and checks lines.

- Every seeded word, everyday or not, needs a blank in a scene of its own topic. Mark it `{id}`, `{id:form}` or `{id|other wording}`.
- No line, title or setting should show what a blank accepts. `npm test` checks the title, setting and lines against every accepted wording, aliases included.
- Scene IDs are stored as finished marks in the browser: never rename one.
- Practising a scene writes no attempts and does not change the schedule.

## Commands
```
npm run dev
npm run typecheck
npm run lint
npm test
npm run validate:content
npm run test:db
npm run build
npm run test:e2e
```
Playwright browsers may not be installed; ask before downloading them. Installed Google Chrome works through a temporary config with `channel: "chrome"`; delete the config afterwards. `npm run test:db` needs local Postgres. Format only the files you edit: `prettier --write src` also rewrites the content JSON and stylesheets.

## Rules
- Commit or push only when asked. Pushing to `main` deploys the site.
- No destructive database changes without approval.
- No paid services or new API costs without approval.
- No new dependency without a stated need.
- No API keys in the browser. The Supabase publishable key is the only key in the client.
- Never fake progress, analytics or a successful request.
- Never reveal an exercise answer before the attempt.
- No unlicensed media; no transcripts in the repository.
- Update the roadmap checklist with each milestone.
