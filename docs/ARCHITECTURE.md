# Architecture

Status: **approved**, partly built. The layers exist. The outbox and row-level sync described below do not yet: the app still syncs one snapshot (milestone 1.4). The relational tables exist on the hosted project, and `supabase/upload-words.mjs` copies the words into them for browsing only.

## Recommendation: extend the existing app

| Area | Brief suggests | Proposed | Reason |
|---|---|---|---|
| Frontend | Next.js App Router | Keep Vite, React, strict TypeScript | A private, offline-first app gains little from server rendering; a rewrite would discard working code and tests |
| Hosting | Vercel | Keep GitHub Pages | Free and already deploying |
| Server code | Next.js routes | Supabase Edge Functions | Only AI and speech calls need a server, to hold keys |
| Styling | Tailwind, shadcn/ui | CSS with design tokens | Existing CSS works; add an accessible primitive only when needed |
| Server state | TanStack Query | Dexie live queries | The local database is what the screen reads |
| Validation | Zod | Zod | Already used |
| Charts | Recharts | Add with the Phase 4 analytics | CSS bars are enough until then |
| PWA | Phase 4 | Phase 1 | Without it the page may not load offline |

**What would change the answer:** wanting public signup, search-engine pages or server rendering. Then Next.js on Vercel is the better base, and the `domain/` and `data/` layers below move over unchanged.

## Layers

```
src/
  app/        shell, routes, navigation
  features/   home, learn, review, notebook, progress, speaking, media, settings
  ui/         shared components and tokens
  domain/     scheduling, grading, exercise generation, analytics (pure, no I/O)
  data/       Dexie schema, repositories, sync
  services/   AI, speech and audio clients
  content/    seed words, scenes, books and drafted pronunciations
supabase/
  config.toml      hosted sign-in settings
  migrations/
  upload-words.mjs one-way copy of the words into the tables
  functions/       ai/, transcribe/ (not built)
```

`domain/` imports nothing from React, Dexie or Supabase. Milestone 1.1 created this layout, except `services/` and `supabase/functions/`, which arrive with AI. Features so far are `home/`, `learn/`, `talk/` (scripted conversations), `read/`, `practice/` (review), `notebook/`, `progress/` and `settings/`. The offline service worker is built from `sw.template.js`.

Conversations are seed content (`content/conversations.json`) with their rules in `domain/conversation.ts`. They keep two values in `localStorage`, outside Dexie, sync and backups: finished scene IDs (`talked`) and the sound choice (`sound`). The part-of-day filter is in `sessionStorage` (`part`). Speech is the browser's own, through `ui/speech.ts`.

## Data flow (target)

1. Screens read and write the local database.
2. Writes also go to an outbox.
3. Sync pushes the outbox and pulls rows changed since the last cursor.
4. AI and speech calls go browser → Edge Function → provider, and need a connection.

## Sync (replaces the snapshot)

- **Attempts are append-only**, with client-generated IDs, so sending one twice is harmless.
- **Scheduling state is derived** from attempts. After a pull, affected cards are recomputed.
- **Editable rows** (notes, words, settings) use last write wins on `updated_at`.
- **Deletes are soft** (`deleted_at`). A missing local row never means "delete".
- **The pull cursor** is a server-assigned change number, re-reading a small overlap so late commits are not skipped.
- **Reset** clears this browser only. Deleting cloud data is a separate, explicit action.

## Security

The site is public, so its publishable key is too.

- New sign-ups are turned off (`supabase/config.toml`, applied 2026-12-28).
- Row-level security on every table.
- Edge Functions verify the session **and** that the user ID equals the owner's.
- Provider keys live in Edge Function secrets only.
- Monthly spend cap checked in the function, plus a limit at the provider.
- Imported transcripts stay in the private database, never in the repository.

## Testing

| Level | Tool | Covers |
|---|---|---|
| Unit | Vitest | scheduling, grading, merging, parsers |
| Integration | Vitest with fake-indexeddb; local Supabase | repositories, sync, row-level security |
| End to end | Playwright | learn, review, add word, export, offline, reset |

AI calls are stubbed in tests. A small fixed set of sentences checks real model judgments on demand.

## Risks

- A free Supabase project pauses after a week without activity. Local study continues.
- Browsers can evict local storage. Sync and export are the backups.
- Migrating existing progress is the riskiest step: export first, keep the old table, and compare counts.
