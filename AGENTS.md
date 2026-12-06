# Exam Quest — implementation instructions

Build and test a small, polished, mobile-first revision web game for a Hong Kong Secondary 2 student. Exam is imminent: prioritize a working experience over complex RPG features. Use the existing prototype and supplied graphics, not a text-only dashboard. No paid services, accounts, cloud database or new image generation required.

## Deliverable
Create a deployable static site in `site/` with `index.html`, JS, CSS and copied optimized WebP assets. Use plain HTML/CSS/JS unless necessary. It should run via a local static server and deploy to any static host. Do not publish without the owner's instruction. Preserve original files. Include concise run/deploy instructions.

## Visuals and navigation
- Main world map: `assets/vibrant_floating_islands_learning_map.webp`. Display the full image without distortion. Add accessible HTML buttons positioned over each island using percentages relative to the image: history upper left, English upper right, maths middle left, science middle right, Chinese lower left, future lower right; center hub opens progress. Check actual image positioning at desktop and mobile. On narrow screens provide a readable subject list too. Use actual artwork, not emoji substitutes.
- Only History and English are playable; other islands are clearly labelled coming soon. Never mix questions between subjects, including bosses and wrong-answer review.
- History landing: `floating_chinese_imperial_island.webp`, with six labelled clickable chapter hotspots. Use the six individual illustrations as chapter covers and quiz-side art. Keep text and controls separate from illustrations.
- English landing: use upper-right English island area of the world map as temporary artwork (crop with CSS or create a derivative); no dedicated English chapter art has been supplied. Use the existing color palette and simple CSS accents for the four units. Do not block launch on this.
- Warm off-white canvas, fine dark outlines, saturated red/yellow/lime/teal/violet, bold readable typography. Use the reference illustration for art direction only, not as a game asset. Avoid pixel art, generic dark dashboard, dense UI. Provide subtle animation and reduced-motion support. Touch targets at least 44px.

## Chapter mapping (all filenames in assets/)
| Subject / level | Artwork |
|---|---|
| History 1 蒙古的崛起 | mongolian_grasslands_adventure.webp |
| History 2 元朝的建立 | yuan_imperial_palace_celebration.webp |
| History 3 統治政策 | imperial_government_district_in_motion.webp |
| History 4 民族關係 | multicultural_silk_road_marketplace.webp |
| History 5 重要發明西傳 | chinese_inventions_workshop_adventure.webp |
| History 6 元代娛樂與文化 | yuan_festival_celebration_spectacular.webp |
| English 1 | Unit 1 Present, Past & Future |
| English 2 | Unit 2 Present Perfect & Past Perfect |
| English 3 | Unit 4 Conditionals (Types 0–2) |
| English 4 | Unit 19 Connectives |

## Gameplay
- `data/questions.json` contains the existing 70 MC questions (39 history, 31 English). Use as baseline; shuffle options without changing answer identity. Review against supplied study PDFs; scanned pages may require visual inspection. Use the generated exercise PDFs for additional practice only after checking answers against source notes. Do not silently invent curriculum content. Use stable question IDs.
- One question at a time, immediate correctness and explanation, next button. No punitive lives or countdown. XP, stars (60/80/100%), individual chapter and subject-only boss rounds, retry missed questions. Track unique questions answered and last correctness separately from cumulative attempts. Local storage per subject; handle unavailable storage. Provide reset with confirmation. No external tracking or collection of student data.
- Prioritize MC, then add deterministic fill-ins or ordering only if time permits. Do not require an AI grading backend. Illustrations are stylized, not historically accurate teaching diagrams; do not test recognition of their anachronistic details.
- Preserve question bank modularity for future subjects.

## Acceptance tests
1. Main map displays real artwork and opens both active subjects; locked islands do not start quizzes.
2. All 10 chapter entries work; every question and explanation belongs to the selected subject.
3. Correct and incorrect responses score once; shuffled choices still grade correctly. Wrong-answer retry and boss stay within subject.
4. Reload preserves local progress; report reflects actual answers; empty states work.
5. Test mobile 390px, tablet and desktop; no horizontal overflow, obscured text, or unusable hotspots. Keyboard access, focus, alt text and reduced motion.
6. No missing assets or console errors. Run available browser tests and report exactly what passed and any remaining limitations.
