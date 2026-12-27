# Learning engine

Status: recall and recognition are implemented. Similar-word, AI and listening exercises are later phases.

## Unit of scheduling

One card per **(sense, skill)**.

| Skill | Question | Phase |
|---|---|---|
| recognition | Do you know what it means? | 1 |
| recall | Can you produce it from a picture, situation or definition? | 1 |
| listening | Can you catch it in speech? | 3 |

Collocation and usage are exercise variants that feed `recall`. Pronunciation is practised but not scheduled unless a real assessment service is added.

A sense's recall card unlocks after its first successful recognition.

## Scheduler

Use [ts-fsrs](https://github.com/open-spaced-repetition/ts-fsrs). Start with desired retention 0.9 and **fuzz off**, so replaying the attempt log gives the same schedule on every device. Store the library and parameter version with each card; confirm the replay API against the installed version.

## Outcome to rating

| Outcome | Rating |
|---|---|
| Wrong or skipped | Again |
| Correct with a hint, or slow self-reported recall | Hard |
| Correct unaided | Good |
| Valid alternative, but not the target | No rating; show the target and ask again later |

The learner can set a word’s status and next review by hand (see below). Practice outside the schedule is logged but does not move it.

## Exercises

| Type | Skill | Grading | Phase |
|---|---|---|---|
| Visual recall | recall | rules | 1 |
| Cloze | recall | rules | 1 |
| Definition to word | recall | rules | 1 |
| Meaning choice | recognition | rules | 1 |
| Similar-word choice | recognition | rules | 2 |
| Sentence construction | recall | AI | 2 |
| Natural rewrite | recall | AI | 2 |
| Conversational recall | recall | rules, then AI | 2 |
| Listening and dictation | listening | rules | 3 |

Every type implements one interface: `build(sense, history)` returns a prompt, `grade(prompt, answer)` returns an outcome. Rules run first. AI is asked only when rules cannot accept an open answer.

Scripted conversations are practice outside this engine. A line is accepted if it matches the script or a listed wording, otherwise the learner decides. No attempt is recorded and nothing is rescheduled.

## Daily queue

A Daily round holds what is left of the day's targets (defaults: 10 new words, 20 reviews; `newGoal` and `reviewGoal` in preferences).

1. Due reviews, most overdue first, up to the review target.
2. New words up to the new-word target, taking the weakest topics first and interleaving them.

A word studied today counts as a review if it was tried on an earlier day, even skipped, or had been given a status by hand; otherwise it is new. Learn warns when the backlog exceeds two days of reviews. Review runs every due word, without a limit.

## Difficulty

New: meaning choice. Young: cloze with first letter available. Established: visual or situation recall without hints. Mature: sentence construction.

## Notebook status (derived)

| Status | Rule |
|---|---|
| Newly discovered | no attempts |
| Learning | any card not yet in review state |
| Familiar | every card in review state, not yet mastered |
| Actively mastered | recall stability at least 30 days and last recall unaided |
| Needs review | any card past due |

"Needs review" is shown in addition to the other status.

## Estimates

Retention estimates come from FSRS retrievability and are labelled as model estimates. No CEFR level is inferred for the user.

## Changes by hand
A word’s page can set its status and next review date. Every such change is kept on the notebook entry (`plan`, oldest first; syncing keeps both devices’ changes) and `replay` applies each at its time in the history: later answers build on it, and meaning choices from before it are dropped. "Newly discovered" removes the schedule.
