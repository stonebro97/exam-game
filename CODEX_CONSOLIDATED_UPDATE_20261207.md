# Consolidated Exam Quest update — 2026-12-07

Use latest main. Baseline verified today: 833 questions (history 162, English 137, CES 156, Korean 249, Science 129). Counts are snapshots, not constants. Read site/data/questions.json and data/questions.json, preserve newer updates and IDs. Read site/data/korean-subunits.json (17 units, 249 mapped IDs), SCIENCE_CODEX_UPDATE.md, data/history-source-audit-batch-20261207.json and data/english-source-audit-20261207.json.

## Required implementation
- Chinese History: include latest questions across all 13 existing chapters.
- English: include all four units (28,29,24,56 at snapshot); retain existing question types.
- CES: include both chapters (92,64); preserve corrected c-100 answer 生理健康、心智健康、情緒健康、社交健康.
- Korean: retain two parent chapters, implement 17 configured subunits; default 10 questions per session, maximum 12, no artificial repetition; prioritize unseen questions, then incorrect ones; avoid consecutive variants of same vocabulary item; independent subunit mastery and stars; resume sessions and save each answer; 20-question chapter boss when sufficient questions available. Keep Korean audio normal/slow, Traditional Chinese translations, existing IDs and parent progress. Flag unmapped future questions.
- Retain latest Science data, unlock only chapters containing valid questions, keep unconfirmed content unavailable.
- For all subjects, display existing explanation plus optional stepByStepExplanation, optionExplanations (keyed by option text), memoryTips, commonMistakes, sourceReference/source, relatedPractice and relatedPracticeIds; handle absent fields gracefully, show feedback after both correct and incorrect answers.
- Add short practice sessions to other subjects as appropriate (default 10, maximum 12), without changing chapter IDs or introducing new syllabus categories. Do not require all questions in one sitting. Maintain cumulative coverage across sessions. Keep boss/mock exam behavior and clearly separate partial syllabus from complete exams.
- Preserve artwork, layout style, question IDs, XP, stars, wrong-answer revision, existing local/cloud progress and reward eligibility. Verify cloud schema compatibility before adding new progress fields.
- Do not generate new questions, delete audited content, or claim 90%/100% textbook coverage. This is engineering integration only.
- Dynamic counts and availability; verify existing deployment workflow on main question-bank changes, refresh offline cache to avoid stale banks. Do not expose private textbook scans.
- Run tests for all subjects, mobile and desktop, question types, feedback, audio, persistence, subunit mapping, cache and deployment. Report actual tests and remaining limitations. Create a pull request with implementation and validation results; deploy through existing approved workflow.