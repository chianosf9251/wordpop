# Design system

Status: **proposed**. Token values are starting points to check in the browser.

## Current look (replaces any palette or type below)
Direction pinned by the owner: the quilt-fort reading site in the Impeccable gallery (`/gallery/view/3ea63ec76802aab6/`), followed closely: night-blue page, cream paper slips with washi tape, marigold, cherry, teal, plum and moss fabrics, a scalloped canopy, quilt binding down the sides, a top navigation with a stitched Review pill, a gingham greeting, books on wooden planks and a flashlight over the reading page. Each part of the day is a fabric (`src/ui/Tape.tsx`, `src/ui/quilt.css`). The owner picks the background in Settings (six choices). Headings use Bricolage Grotesque, text Atkinson Hyperlegible Next, book pages Literata, all self-hosted in `src/ui/fonts`. Colors live in `src/ui/ui.module.css`.

### Screens as built
- **Learn:** Words and Conversations tabs, then search and a part-of-day dropdown, then one fabric patch per category.
- **Conversation:** paper slips, theirs on the left and yours in marigold on the right. A Finished switch and a Sound button stay at the top while scrolling.
- **Notebook:** a list of 25 rows a page with page numbers below; the column headings sort it, and each state has its own coloured chip.
- **Progress:** summary boxes, then stacked bars of words learned and reviewed; a bar opens that day's words as pill links.
- Long names wrap inside their card.

The sections below are the original proposal. Where they differ, the current look and the app win.

## Direction

An editorial dictionary page, not a dashboard. The word is the largest thing on screen. One primary action per view. Rules and space separate content; cards are used only for things that can be moved or opened.

No gradients, mascots, confetti, or decorative icons.

## Tokens

| Group | Tokens |
|---|---|
| Color | `paper` #FAF8F4 / #161513, `ink` #1C1B19 / #EDEAE3, `muted` #5E5A53 / #A8A399, `rule` #E3DED3 / #33302B, `accent` #1F5C4D / #7FC4AE, `warn` #9A4A14 / #E5A36A |
| Type | serif for headwords and examples (system serif stack), sans for interface; 14, 16, 20, 28, 40, 56 px |
| Space | 4, 8, 12, 16, 24, 40, 64 px |
| Radius | 2 px controls, 6 px sheets |
| Border | 1 px `rule` |
| Shadow | none, except floating menus |
| Motion | 120 ms feedback, 200 ms transitions, off under reduced motion |

Contrast target: WCAG AA in both themes.

## Navigation

Built: a top bar with Home, Review, Learn, Read, Notebook, Progress and Settings. Phones use a bottom bar, with Progress and Settings under More. Speaking and Media are not built.

A section appears only when it works.

## Main flows

1. **Daily:** Home → "Review 12" → one exercise at a time → answer → feedback → next → summary with the next due time.
2. **Learn:** choose a category or suggestion → read the entry → first recall attempt → added to the queue.
3. **Conversation:** Learn → Conversations → category → scene → type each line → summary → learn the new words or go on.
4. **Capture:** add a word from anywhere → (Phase 2) AI drafts the entry → user edits and saves.
5. **Before an episode:** import subtitles → pick expressions → preparation session → after watching, review mode.

## Session screen

Progress is a thin line. Hiding navigation during a session is not built yet. Keyboard: Enter checks and continues, `1`–`4` pick a meaning. Answers are saved as they are given. Focus is always visible and moves to the next input. Feedback is announced to screen readers and never relies on color alone.

## States every screen must have

Loading, empty with a next step, error with retry, offline.
