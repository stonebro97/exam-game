# EXAM QUEST — Codex handoff

EXAM QUEST is a static revision game for Chinese History, English, Citizenship, Economics and Society (CES), beginner Korean, and Science. The approved topics are in [EXAM_SCOPE_UPDATE.md](EXAM_SCOPE_UPDATE.md). The original prototype and illustrations remain in the repository. The original textbook PDFs are unavailable in this checkout.

| Subject | Questions | Coverage |
| --- | ---: | --- |
| Chinese History | 110 | Tang, Five Dynasties, Northern and Southern Song, Song-era Hong Kong, and the existing Yuan chapters |
| English | 83 | Units 1, 2, 4 and 19, including contextual grammar, correction and rewriting |
| CES | 128 | Units 2.1 and 2.2, with preventive scenarios and constitutional and legal questions |
| Korean | 249 | Lessons 1–2, including vocabulary, grammar, reading, listening and short responses |
| Science | 129 | Sections 7.1–7.6 and 8.1–8.6 |

The current bank contains 699 questions at this update. Subject totals and chapter counts in the game always come from the published bank. Science is a partial release. The larger counts in the scope file are planning targets. CES governance questions identify the legal basis or dated change where relevant. For reference, see the [Basic Law](https://www.basiclaw.gov.hk/en/basiclaw/index.html) and [Hong Kong e-Legislation](https://www.elegislation.gov.hk/).

## Play locally

From the repository root, run:

```sh
python3 -m http.server 3000 --bind 0.0.0.0 --directory site
```

Open http://localhost:3000/. The game uses plain HTML, CSS and JavaScript with no install or build command. Each subject has separate local progress and wrong-answer practice. Chinese History, English, CES and Korean also have a 20-question boss and a mock exam. Practice gives immediate feedback and can revisit a missed concept after three intervening questions where the round allows. Mock exams reveal answers after submission. Short responses use a rubric and self-check. Each subject's report can reset that subject after confirmation.

## Deploy

- **GitHub Pages** — Merge the changes into the default branch, then choose **Settings → Pages → Source → GitHub Actions**. Updates merged or pushed to `main` deploy automatically. The workflow also offers **Run workflow** in Actions for manual recovery.
- **Netlify** — Import the repository with no build command. `netlify.toml` sets the publish directory to `site`. For a manual deploy, upload the `site` directory.

All Korean listening exercises use four choices, including items that ask learners to recognise the Korean word or sentence they heard. Playback uses the browser's Korean speech-synthesis voice at 1× or 0.75× and supports replay. Install or enable a Korean voice in the device language settings if playback is unavailable. The game offers an unscored skip in that case. Korean transcripts, Traditional Chinese translations, vocabulary, and grammar notes appear after answering in practice or after submitting a mock exam.

For GitHub Pages, edit the official bank in `data/questions.json` and merge or push it to `main`. The workflow validates existing question IDs, copies the official bank into the site artifact, and checks that the public bank matches the source after publishing. There is no separate Pages copy to update manually. For local or Netlify deploys that serve `site/` directly, refresh the copy with `python3 scripts/stage_pages_bank.py data/questions.json site/data/questions.json`.

Keep existing IDs, subjects, and level assignments stable so saved progress still matches. A chapter opens as soon as its configured level appears in the published bank. Reload the game online to fetch the published bank without using the browser HTTP cache. The service worker saves the latest successful response for offline play.

## Science Island

The 13 chapter numbers listed in [SCIENCE_CODEX_UPDATE.md](SCIENCE_CODEX_UPDATE.md) are stable. Adding a question with `subject: "science"` and one of those level numbers enables that chapter when the updated bank is deployed. Sections 7.1–7.6 and 8.1–8.6 are open. Section 7.7, Science Boss and mock exams remain unavailable. The existing four-subject treasure criteria still apply.

Science saves on the current browser until the cloud service supports it. Apply the Science migration below to enable cross-device Science progress.

Future questions can supply optional `stepByStepExplanation`, `memoryTips` and `commonMistakes` arrays, an `optionExplanations` object keyed by the exact option text, a `source` string and `relatedPracticeIds` with same-subject question IDs. The existing plain explanation still works. The initial Science source page ranges and handwritten answers are only partially audited.

Question material can include:

- `circuitDiagram` with `src` (a reviewed SVG under `site/assets/science/`, referenced as `assets/science/name.svg`), `alt` and optional `caption`. Diagrams cache after loading online.
- `chemicalEquation` as plain text with the required symbols or Unicode subscripts.
- `experiment` with an optional `title`, `description` and an `observations` array.
- `dataTable` with a `caption`, array of `headers` and array of `rows` with the same number of cells as headers.

## Optional cross-device cloud saves

Local play works with the empty, checked-in `site/cloud-config.json`. Players can keep using local saves without a Supabase project or game account.

1. In the [Supabase Dashboard](https://supabase.com/dashboard), choose **New project** and create a Free plan project. Keep the database password in your password manager.
2. Open **SQL Editor → New query** and use **Run** to apply each migration below that you have yet to run, in order. Existing save codes and progress carry over.
   - [Initial cloud-save migration](supabase/migrations/202612060001_cloud_saves.sql)
   - [Four-subject migration](supabase/migrations/202612060002_four_subject_cloud_saves.sql)
   - [Expanded question ID migration](supabase/migrations/202612060003_expanded_question_ids.sql)
   - [Science cloud progress migration](supabase/migrations/202612070004_science_cloud_progress.sql)

   If the first three migrations are already applied, run only the fourth. Queued answers retry automatically or when players choose **立即同步**.
3. In the project's **Connect** dialog, copy the **Project URL** and the **Publishable key** (starts with `sb_publishable_`). These two values are designed to be public. Keep the database password, `sb_secret_` key, and legacy `service_role` key out of the site and repository.
4. In GitHub, open **Settings → Secrets and variables → Actions → Variables → New repository variable**. Add `SUPABASE_URL` for the Project URL and `SUPABASE_PUBLISHABLE_KEY` for the publishable key.
5. The next push to `main` applies the variables at deployment. To apply changes to variables immediately, use **Actions → Deploy Exam Quest to GitHub Pages → Run workflow** on `main`. The workflow generates the public configuration for that deployment. For local development or a manual Netlify deploy, supply the same public values as `{"url":"https://YOUR_PROJECT.supabase.co","key":"sb_publishable_..."}` in `site/cloud-config.json` before serving or uploading `site/`.

To verify the setup, open **雲端存檔 → 開啟雲端存檔** in one browser, save the private code, then open an independent browser profile and choose **載入存檔** using that code. Existing local progress is included when creating a save. Loading a save onto a browser with unrelated progress requires confirmation and replaces the active local profile.

The game can reopen offline after the first online visit finishes caching its files. Each answer is queued locally, then uploaded automatically on reconnection, when the tab becomes visible, or via **立即同步**. The backend applies each operation once, keeps the best chapter and boss scores, and tracks the last answer in server application order. A subject reset discards earlier-generation offline operations for that subject. Each private code grants read and write access to its save, so store it like a password. There is no email recovery.

## Practice sessions

Practice sessions are saved per browser and origin. Each subject, chapter, Korean subunit, and practice mode has its own resume card. **重新開始** clears that active round after confirmation. XP, stars, and wrong answers already earned remain in the study report. If a bank update removes or changes a question, the saved round skips that item and keeps the rest of the original order.

For hosted Science cloud saves, apply [migration 004](supabase/migrations/202612070004_science_cloud_progress.sql) after the three earlier migrations. Existing save codes acquire a Science record on the next sync. While the server still uses the older schema, Science continues to save on the current browser. Once enabled, each browser imports its earlier local Science progress once per linked save. Imports add attempt and XP totals, retain the best stars, and keep an item in wrong-answer review if either record marked it wrong. A reset made in the cloud takes precedence over a pre-sync local snapshot. Active-round resume stays on the current browser.
