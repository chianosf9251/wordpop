# Wordpop

A local-first English practice app. React and strict TypeScript run under Vite at `/wordpop/`. Hash routes work on static hosting. The desktop study card pairs a large visual with a response panel. Phones stack the panels. Local practice works without an account. Optional Supabase cloud sync requires email sign-in.

## Learn

Learn has two tabs over the same categories. **Words** starts a round of new words from a category. **Conversations** opens that category's scenes.

- A dropdown narrows both tabs to one part of the day, the same as the category colors: food (red), home (teal), out and about (yellow), work and study (purple), everything else (green). The choice lasts until the browser tab is closed.
- A search box finds conversations by title, setting, speaker or category.
- The practice screen has a **Back** button that returns to the page you opened it from, such as Learn, the Notebook or a word. The round stays open: Review or Home's Continue returns to it, while picking a category starts a new one.

## Conversations

98 short scenes cover every built-in word. Someone speaks and you type your line.

- Each blank shows the word's meaning, with a hint giving the first letter of each word, the Chinese hint if enabled, and Show answer.
- Listed alternative wordings are accepted. If yours is not listed, you see the script's wording and may keep yours with **Mine means the same** (not counted as unaided).
- Each new line is read aloud by the browser, and yours once you answer. **Sound off** stops and silences the chat. A browser may block the first line if the page was opened directly, without a click.
- Reaching the end marks a scene finished, and the **Finished** switch changes it by hand. Each category lists scenes under **To do** and **Finished**.
- At the end you can start a round with the scene's new words.

Finished marks and the sound choice are kept in this browser only: not synced or in backups. Reset clears the finished marks. Scenes are AI-drafted, and practising them does not change the review schedule or progress.

## Reading room
Separate from Learn, Read holds three US public-domain books (Daddy-Long-Legs, Pygmalion, Democracy), split into chapters. Words from your list and a glossary are underlined; point at or tap one to see its meaning beside the page, hear it, or save it to the Notebook. The flashlight can be switched off. Books work offline after the app is cached. Glossary meanings are AI-drafted.

## Study

Start with a ten-card diagnostic. Afterwards the app opens on Home, which offers the next step; Learn introduces up to ten new words from a category, and Review runs the practice screen. A new word in a Daily or Review round starts as a meaning choice (press 1–4), with the wrong meanings taken from the closest words by part of speech, topic and wording; recall unlocks once you recognise it. Recall uses a picture, a sentence with a blank, or the definition alone. The daily target is 10 new words and 20 reviews, both adjustable in Settings; a Daily round offers what is left of it, reviews first. A word tried before today (even skipped), or given a status by hand, counts as a review. Open Session to choose Daily, Review, Saved or Custom, a situation and a type. Starting another round closes the old queue and preserves its grades. Enter checks and then advances. Every typed question shows the description. **Review due words** is offered between rounds. Use Letters for spelling help, or opt into separate Traditional Chinese hints. Speech is supplied by the browser.

### Notebook

The Notebook opens with all 557 entries, 25 to a page, sorted by state from newly discovered to mastered, each state in its own colour. Its columns include the date each word was added (words from before dates were kept show Dec 27, 2026), the next review date and **Recall**, the share of first tries on which you typed the word unaided. Press a column heading to sort by it, and again to reverse.

- **Narrowing the list:** search with Cmd/Ctrl+K; filter by state, category, type, estimated level, source or date added; or use the Everyday, House of Cards, Top 20, Useful and Spelling buttons.
- **Practice:** practise ten of the matching new words, or the ones in Learning, or tick rows to practise those, mark them all with a state, or add them to favorites.
- **A word's page:** its description with the Chinese hint, your own example sentence and note, status and next review date (both can be set by hand; later practice carries on from there), recent attempts, and Previous and Next through the list you opened it from. You can edit or remove it; a removed word cannot be brought back in the app.
- **Adding words:** Add word accepts comma-separated tags and a sentence with a single triple underscore. Bulk import reads Markdown tables, tab-separated rows and word — meaning lists, suggests matching categories as you type, and lowercases an entry’s first letter unless it is a name.

Everyday selects the original 100 and the 270 text entries; the latter carry an estimated CEFR level. Every built-in word shows a pronunciation (AI-drafted, not yet reviewed by a person). Words you add later have none. House of Cards selects 187 additional entries, including contrasts and a Top 20 subset. The two senses of curb and drizzle have separate IDs. New series words enter practice through explicit selection. Studied ones can return for review. Edits are browser-local until cloud sync is enabled. Renaming a target keeps its history but switches to a contextual prompt.

### Progress

The boxes show today's new words and reviews against your targets, the day streak, words due and mastered, and recall figures. The chart counts new words and reviews for each day the same way, right or wrong; click a bar to list that day's words, with a dashed outline on any not answered right yet.

Dexie stores attempts, card projections, sessions, preferences (including local catalog overrides) and notebook records in IndexedDB. Reviews are scheduled with FSRS from the attempt log, aiming for 90% retention: a correct recall grows the interval, help grows it less, and a miss or skip comes back in ten minutes. A valid alternative does not change the memory estimate and is asked again. Cards saved by the old fixed intervals are recalculated on first load. Early, Saved and Retry rounds don't advance the schedule. The first eligible attempt per word and study day counts toward independent recall.

Settings offers light, dark or system theme and a choice of six soft background colors. It also exports and imports CSV; importing never overwrites your own edits or notes. After one online visit the app opens without a connection.

## Words

| File | IDs | Contents |
|---|---|---|
| `src/content/catalog.v1.json` | wp001–wp100 | Everyday objects and actions with pictures, in ten daily topics |
| `src/content/series.json` | hc001–hc187 | *House of Cards* context cards |
| `src/content/expansion.json` | ex001–ex270 | Everyday vocabulary and conversation phrases, text only |

For everyday practice, open Learn and pick a daily topic: kitchen, laundry, repairs, campus, errands, restaurants, transit, travel, clothing or devices. Each has lines you would say or hear there, such as ordering or reporting a leak. “Research and lab talk” and “Conversational expressions” cover work and small talk. A topic introduces its picture words first, then its phrases. The phrases also accept other natural wordings, such as “can I have” for “can I get”: the app says it works too, leaves the schedule's memory estimate alone and asks again soon so you learn the stored phrase.

After a release that adds words, reload the app on every device before syncing. An older copy does not recognise the new IDs.

## Cloud sync and GPT import

Sign in under Settings → Cloud sync using the same email on each device. Existing browser data is merged into the account's private snapshot. Word edits, tags, notes, saves, preferences and completed attempts sync automatically after changes, when returning online, and periodically while the page is visible. Active practice rounds stay on the device where they began. Concurrent independent edits merge, while concurrent changes to the same vocabulary field or note use the most recent or locally changed value. A JSON backup remains available.

Supabase row-level security permits browser access to its own account only. The migration in `supabase/migrations` creates the versioned snapshot table and an administrator-only `wordpop_add_vocabulary` batch function. In Settings → Connect GPT to Wordpop, copy the personalized plugin setup prompt. Connect the Supabase and Plugin Creator connectors to create a personal Wordpop plugin. The function adds vocabulary to the signed-in account without exposing the server key to the frontend. The browser will pick up GPT-added entries during its next sync.

The frontend includes only the project's public publishable API key. The free Supabase plan may pause the project after inactivity. The local cache remains available and sync can resume when the project is active. Sign-out retains offline data in the browser; a different account must use a different browser profile, or reset this one first. Settings → Reset data clears only this browser and signs it out. The account's cloud snapshot is kept and returns at the next sign-in.

## Supabase project

The app uses the project `ovxqtkmqtbwffdjkyeto`; its address and publishable key are in `src/data/cloud-config.ts`. New sign-ups are turned off, so only the existing account can sign in. Sign-in links may return to the live site or to the local addresses listed in `supabase/config.toml`.

The Supabase CLI is a development dependency. Sign in once with `npx supabase login`, then `npx supabase link --project-ref ovxqtkmqtbwffdjkyeto`. Preview before changing the hosted project:

```
npx supabase db push --remote --dry-run    # new migrations
npx supabase config diff                   # settings in config.toml
```

`db push` and `config push` apply them.

The word tables (`entries`, `senses`, `examples`, `categories`) hold a copy of every word for browsing in Supabase. The app does not read them, so refresh the copy after adding or editing words:

```
node supabase/upload-words.mjs words.sql
npx supabase db query --remote -f words.sql
```

`words.sql` holds your words. Git ignores it; delete it when you are done. Words removed in the app are marked deleted in the tables, not erased.

## Backups

Settings → Export backup downloads JSON including local word edits and progress. Keep it private. On a new browser use Settings → Restore JSON, check the counts and timestamp and confirm replacement. First export the destination's data if needed. A CSV export holds words, pronunciation, notes and your example sentences, but no progress. Importing takes pronunciation only for your own words. Backups omit the raw response in active feedback. Version 1 accepts its own schema up to 25 MB. Deleted entries are archived locally. Future schema changes will need explicit migrations.

Storage belongs to the browser profile and origin. Other projects on that origin can access it. Avoid sensitive notes. Clearing site data can erase everything. Temporary mode disappears on refresh. Browser speech may rely on platform services.

## Media coverage

- wp001–wp100 each have local cues. 60 are still illustrations and 40 animated SVGs with separate before/after views. No text-only fallback IDs in the original deck. Some illustrations are schematic and rely on sentence context.
- hc001–hc187, ex001–ex270 and custom entries are contextual text cards with definitions and sentence blanks. No show footage is used.
- See [credits](public/credits.html) and [asset metadata](src/content/catalog.v1.json). All artwork is original CC0 drawings.

## Development

Use the Node version in .nvmrc. Run `npm ci`, `npm run dev`, `npm run typecheck`, `npm run lint` (format check), `npm run validate:content`, `npm test` (includes checks that the conversations cover every word and do not show a blank's answer elsewhere in the scene), `npm run test:db` (needs a local Postgres; set `PG_BIN` if it is not Homebrew's version 18), `npm run build` and `npm run preview`. For browser coverage install `npx playwright install chromium webkit`, then run `npm run test:e2e` after building. The suite starts its own local preview.

Pages builds on main or manual dispatch. To roll back, revert the application commit and redeploy while keeping database compatibility. Never clear browser storage as a deployment step.
