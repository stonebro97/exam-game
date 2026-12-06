# Science Island — Codex integration handoff

The two existing question banks (site/data/questions.json and data/questions.json) now contain 596 questions, including 26 science questions with stable IDs. Science is currently in comingSoon in site/game.js. Use existing science-island artwork and existing map position.

## Scope and rollout
Source: user's uploaded IMG_4695.jpeg.pdf (234 scanned pages; not included in public repository). Do not invent questions or broaden syllabus from this outline. Initial bank covers 7.1–7.4; further source-audited content will be added separately.

Stable level numbers (do not renumber when new questions arrive):
1  7.1 空氣
2  7.2 光合作用
3  7.3 呼吸作用
4  7.4 植物的氣體交換
5  7.5 動物的氣體交換
6  7.6 大自然中氧和二氧化碳的平衡
7  7.7 空氣質素 (正文未確認; unavailable)
8  8.1 簡單電路
9  8.2 電流
10 8.3 電壓
11 8.4 電阻
12 8.5 電路 (串聯與並聯)
13 8.6 家居用電 (confirmed PDF pages 154–176 and workbook 231–234; initial 12 questions staged in data/science-8-6-reviewed-20261207.json).
Do not include 8.7 until its正文 is confirmed. 7.7 also remains unconfirmed. Section labels are provisional where not fully verified.

## Implementation
- Move science from comingSoon to worlds, keeping maths as coming soon.
- Use science-island for hero and chapter fallback; retain other existing illustrations and hotspots. Update outdated four-subject and coming-soon copy.
- Derive available levels from actual science questions in the bank. Enable levels 1–4 now and level 13 once its staged questions are integrated; display remaining levels as not ready without routing to an empty quiz. Guard direct hash navigation to unavailable levels. Mark Science clearly as partial revision content.
- Science practice, review, XP, stars and saved progress should work independently. Inspect all hard-coded subject lists in cloud-save.js, backend storage/validation/rules, tests and progress reports. Ensure safe migration and compatibility with existing four subjects' stored records. Do not enable cloud writes for Science unless backend supports them; provide explicit local-only fallback if necessary.
- Keep Science Boss/mock exam disabled or explicitly labeled partial syllabus; do not imply full exam readiness. Preserve reward eligibility for existing subjects and avoid retroactively invalidating previously earned rewards or certificates.
- Extend answerDetails to optionally render stepByStepExplanation, optionExplanations keyed by option text (not position), memoryTips, commonMistakes, source and relatedPracticeIds, retaining old explanation fallback. Treat current science explanations as preliminary; some distractor explanations are shared, related practice arrays are empty, source ranges are broad, and handwriting audit is incomplete. Do not display claims of full verification.
- Preserve question IDs and all other subjects' data and current visual changes. Use existing asset fallback if specific science chapter art is unavailable.
- Plan support for accurate SVG circuit diagrams and experimental/data questions later; don't introduce invented textbook data or unsafe experiment instructions.
- Update offline cache and any manifests as needed; test direct routing, no-question states, practice feedback, storage, mobile, Korean listening regression, and existing tests.
- Create a pull request, summarize changed files, actual tests and remaining content gaps. Do not claim complete source coverage or publish the private textbook scan.

The source-grounded content audit is separate from this engineering handoff.