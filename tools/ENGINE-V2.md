# Engine version 2: notes for whoever edits the code

Built 26 December 2026 from parishram-engine-rules.pdf, tasks 1 to 10. `tools/` and `tests/` need not go on the public site.

## Files
| File | What it does |
|---|---|
| js/parishram-engine.js | 2.0.0. Judging, ranking, plans, checks, day planner, predictions. Every number is in CONFIG |
| js/question-picker.js | Chooses sets of questions; `verify` checks them with separate code |
| js/test-planner.js | Sectional, chapter and full tests; when to suggest one; expected score |
| js/progress-model.js | Bars, levels, both heat maps |
| js/engine-page.js | Shared by both pages: reads the map and saved progress |
| next-step.html, js/next-step.js | Next step page |
| progress.html, js/progress.js | Performance page |
| css/engine.css | Styles for both pages |
| content/engine/skill-map.json | Now has options, chapters, passages, Assam, difficulty and reserved papers. Made by tools/build_content.py |
| tools/patch_app_v2.py | Every edit to the built app and older pages. Already applied: copy these into the source, do not run it |

Tests: `node --test tests/*.test.js` (56 tests).

## Saved data
Everything is in `sukapha_engine_v1`. Version 1 saves still open. New fields beside `plans`: `tests`, `booked`, `predictions`, `prefs`.
Only `plans` is covered by account sync, so the others need adding to the sync list before sync is switched on.
Answers may now carry `sec` (seconds on screen) in `apsc_upsc_tracker_meta_v1`. Sync does not carry `sec` yet.

## Choices the rules left open
1. After a finished check, a bar uses whichever is kinder: answers since that plan, or all answers. Otherwise a right answer could lower a bar when a check closes. Advice always uses answers since the plan.
2. When BKT and the statistics disagree, the 5 answers after the first disagreement settle it, worked out from the history.
3. If those 5 answers show a weakness, its need score uses the accuracy score alone, because BKT has been overruled.
4. Speed uses the question's own paper time, or the learner's exam if the question's paper is not confirmed.
5. "One task in five" for unjudged topics applies within a day: one in every five tasks chosen.
6. Until half of a subject's exam weight is judged, its level uses all the subject's answers together. A learner with 50 answers is placed without the 15-question test.
7. Current Affairs and Aptitude have one chapter each, so their microtopics are shown as topics.
8. A passage longer than 5 questions, or with questions on two topics, is used only in larger sets.
9. Reserved: APSC CCE 2025 and 2024, UPSC CSE 2026 and 2025, CDS (II) 2025 maths, NDA (II) 2026 maths, SBI PO 1 August 2026 Shift 2, APSC JE 03/2026. CDS GK, CAPF and NDA GAT have no complete paper to reserve. The older question bank and mock builder can still show reserved questions.
10. The Daily Quiz counts as practice for BKT, because it is not in the rules' list of tests.
11. Tests for non-bank exams use only four-option questions.

## Waiting for a decision
- Assam share in an APSC full test (33 used; our papers show 26%).
- Marking rules against official notices. The "when a guess pays" advice is not shown until then.
- Exam times for CDS GK, NDA GAT, CAPF and APSC allied: no speed advice for them yet. CAPF, NDA GAT and allied have no built full test.
