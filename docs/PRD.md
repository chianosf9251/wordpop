# Product requirements

Status: **approved**.

## Who and why

One user: a native Traditional Chinese speaker, graduate student in the US, TOEFL 100 (25 in each section). Reads academic English well. Wants to *produce* everyday words and natural expressions, not only recognize them.

Success means: shown a situation, the user says or types the right expression without help, weeks after first meeting it.

## Reference product

Source: the public landing page of https://glite.ai/, read 2026-12-26. The app itself was not installed or used, so this says nothing about its internal behaviour.

| Glite advertises | What we take from it |
|---|---|
| Phrasal verbs and idioms for intermediate and advanced learners | Same focus; no beginner content |
| "Break the habits of your native language" | Natural-expression correction, tuned to Mandarin speakers |
| Short speaking lessons to practise active vocabulary | Scenario practice built around target expressions |
| Learn a show's words before watching it | Transcript import with a preparation mode |
| Reimagined flashcards, video examples, adaptive learning | Several exercise types per sense, visual cues, FSRS |
| "X-Ray your English skills" | Mastery per skill, with the calculation shown |
| Audio lessons, pronunciation | Speech synthesis first; real assessment only if a provider is added |

We copy no branding, layout, text or media.

## Where we start

The existing Wordpop app already has: 287 entries (100 with original artwork, 187 *House of Cards* context cards), typed recall with hints, fixed-interval review, a searchable notebook with bulk import, progress screen, JSON backup, optional Supabase sync.

Gaps: no FSRS, one mastery value per word, no AI, no speaking, no transcript import, no offline page load (no service worker), and whole-snapshot sync.

## Scope

### MVP (Phase 1)
- Sign-in restricted to the owner.
- Normalized data, with existing progress migrated.
- FSRS scheduling for two skills: **recognition** and **recall**.
- Exercises: visual recall, cloze, definition-to-word, meaning choice.
- Home (next action first), Learn, Review, Notebook, Progress (basic), Settings.
- Add a word by hand; CSV and JSON export; offline use.

### Later
- Phase 2: AI-written entries, sentence evaluation, expression correction, confusable words, tutor.
- Phase 3: listening, speaking scenarios, recording, transcription, SRT/VTT import.
- Phase 4: adaptive curriculum, richer analytics, FSRS parameter fitting.

### Added since approval
A reading room with public-domain books, and scripted conversation practice. The scripted scenes are not the speaking or tutor features of Phases 2 and 3. Built-in words show a drafted pronunciation, and a copy of every word can be browsed in Supabase.

### Deliberately out
- Multi-user features, sharing, payments, leaderboards, mascots.
- Pronunciation scores without a real assessment service.
- Scraping video platforms or storing copyrighted video.

## Simplifications for personal use

| Brief asks for | Proposed | Why |
|---|---|---|
| Seven mastery dimensions | Two scheduled in MVP, listening added in Phase 3; usage and collocation as exercise variants | Seven cards per sense would be about 2,100 cards for 300 entries |
| Eight navigation sections at once | Ship a section only when it works | The brief forbids placeholder functionality |
| Daily statistics table | Computed from the attempt log | One source of truth |
| AI response cache, rate limiter, cost dashboard | One usage table with a monthly cap | One user |
| About 300 new entries | Keep the 100 everyday entries, add about 200 in missing categories; treat the 187 show entries as a media collection | Quality over count; the show terms are mostly political |

## Requirements that hold in every phase

- English first. Chinese appears only on request.
- The answer is never visible, in text, alt text, file name or audio, before the attempt.
- A valid alternative answer is never marked wrong. If the app cannot judge, it says so and lets the user decide.
- No fabricated progress, and no fake success when a request fails.
- CEFR labels and any level estimate are marked as estimates.
