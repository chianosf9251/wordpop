# AI integration

Status: **proposed**. Phase 2 and later. Nothing is paid for without approval.

Today the site makes no AI calls. The `ai_feedback` and `ai_usage` tables exist on the hosted project but are empty. The one optional AI link is **Connect GPT to Wordpop**, where the owner's own ChatGPT adds words through `wordpop_add_vocabulary`.

## Shape

```
browser → Edge Function (auth, owner check, budget) → provider adapter → model
```

One interface, `generate(task, input, schema)`, with adapters for Anthropic and OpenAI-compatible APIs. The model per task is configuration, not code.

## Tasks

| Task | Suggested start | Cached |
|---|---|---|
| Write a vocabulary entry | Claude Sonnet 5.6 | saved as content; user reviews first |
| Explain, compare words | Claude Sonnet 5.6 | by sense pair |
| Judge a sentence | Claude Haiku 5.5, move up if the test set shows errors | no |
| Extract expressions from a transcript | Claude Sonnet 5.6 | by file hash |
| Tutor conversation | Claude Sonnet 5.6 | prompt caching |

## Feedback contract

Every response is validated with Zod. An invalid response is retried once, then shown as an error.

```ts
{
  verdict: "ungrammatical" | "unnatural" | "natural" | "wrong_register",
  usesTarget: boolean,
  issues: { span: string; explanation: string; kind: string }[],
  suggestions: string[],
  confidence: "high" | "low"
}
```

Low confidence is shown as such and does not change the schedule. The user can dispute any verdict.

User text and transcripts are data. The system prompt says to ignore instructions inside them, and the functions give the model no tools.

## Speech

| Need | Start with | Upgrade |
|---|---|---|
| Playback | browser speech synthesis | generated audio files |
| Recording | MediaRecorder | |
| Transcription | paid speech-to-text | |
| Pronunciation score | **none** | Azure pronunciation assessment |

Feedback from a transcript is labelled "based on what was transcribed". It says nothing about pronunciation.

## Estimated cost

Prices checked 2026-12-26. Usage figures are assumptions, not measurements.

Claude, per million tokens ([official](https://platform.claude.com/docs/en/about-claude/pricing)): Haiku 5.5 $0.10 in, $0.50 out (prompts up to 100k); Sonnet 5.6 $2 in, $10 out; batch is half price.

| Monthly use | Assumption | Cost |
|---|---|---|
| Sentence checks | 900, 1.5k in, 300 out | Haiku about $0.30; Sonnet about $5.40 |
| Tutor | 600 turns, 3k in, 250 out, Sonnet | about $5 before caching |
| Transcripts | 10 episodes, 12k in, 4k out, Sonnet | about $0.65 |
| Transcription | 300 minutes at about $0.0045 | about $1.35 |
| Hosting and database | GitHub Pages, Supabase free | $0 |
| **Total** | | **about $7 with Haiku checks, $12 with Sonnet** |

One-time: writing 300 entries in batch on Sonnet, under $5.

Caveats:
- The transcription price is from third-party listings; `gpt-4o-mini-transcribe` is reported as shutting down on 2027-02-26, so do not build on it. Verify before Phase 3.
- Azure's free speech tier is reported as 5 audio hours a month, shared with pronunciation assessment (third-party sources).
- Supabase free: 500 MB database, 5 GB egress, pauses after a week idle ([pricing](https://supabase.com/pricing)).
- The Claude API has no free tier; the minimum credit purchase is $5.

Default cap: **$15 a month**. At the cap, AI features stop with a clear message; review keeps working.
