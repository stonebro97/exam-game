# EXAM QUEST — Codex handoff

1. Extract this ZIP into a project folder.
2. Open that folder in Codex. Ask it to read AGENTS.md and implement the static website in site/.
3. Review its preview and test results, then deploy the site/ folder to a static host if desired.

Suggested initial prompt: Read AGENTS.md, inspect the existing prototype, question bank and artwork, then implement and test the complete playable History and English website. Use the provided visual assets and keep subjects separate. Prioritize fast delivery. Report blockers and deployment instructions.

Folders: assets/ contains nine original transparent PNG illustrations and optimized WebP copies; data/ contains 70 extracted prototype questions; prototype/ contains the original working HTML; reference/ contains the user's art direction reference; study/ contains the original scanned textbook PDFs and two generated practice papers. The study PDFs are for development reference, not public deployment. Dedicated English artwork has not yet been generated; the master map includes an English island. No live site has been deployed and this package is not itself an integrated final website.

## Play locally

From the repository root, run:

```sh
python3 -m http.server 3000 --bind 0.0.0.0 --directory site
```

Open http://localhost:3000/. The game uses plain HTML, CSS and JavaScript with no install or build command. Chinese History and English have separate progress saved in the current browser. Each subject's report can reset that subject after confirmation.

## Deploy

- **GitHub Pages** — Merge the changes into the default branch, then choose **Settings → Pages → Source → GitHub Actions**. Run **Deploy Exam Quest to GitHub Pages** manually from the Actions tab.
- **Netlify** — Import the repository with no build command. `netlify.toml` sets the publish directory to `site`. For a manual deploy, upload the `site` directory.

Only `site/` is deployed. Update the source bank in `data/questions.json`, then copy it to `site/data/questions.json` when changing questions. Keep existing question IDs stable so saved progress continues to match them.

## Optional cross-device cloud saves

Local play works with the empty, checked-in `site/cloud-config.json`. Players can keep using local saves without a Supabase project or game account.

1. In the [Supabase Dashboard](https://supabase.com/dashboard), choose **New project** and create a Free plan project. Keep the database password in your password manager.
2. Open **SQL Editor → New query**, paste the contents of [the cloud-save migration](supabase/migrations/202612060001_cloud_saves.sql) and click **Run** once. The migration grants the public API access to a single save-code-checked function. The save tables are private.
3. In the project's **Connect** dialog, copy the **Project URL** and the **Publishable key** (starts with `sb_publishable_`). These two values are designed to be public. Keep the database password, `sb_secret_` key, and legacy `service_role` key out of the site and repository.
4. In GitHub, open **Settings → Secrets and variables → Actions → Variables → New repository variable**. Add `SUPABASE_URL` for the Project URL and `SUPABASE_PUBLISHABLE_KEY` for the publishable key.
5. After merging, open **Actions → Deploy Exam Quest to GitHub Pages → Run workflow** and select `main`. The workflow generates the public configuration for that deployment. For local development or a manual Netlify deploy, supply the same public values as `{"url":"https://YOUR_PROJECT.supabase.co","key":"sb_publishable_..."}` in `site/cloud-config.json` before serving or uploading `site/`.

To verify the setup, open **雲端存檔 → 開啟雲端存檔** in one browser, save the private code, then open an independent browser profile and choose **載入存檔** using that code. Existing local progress is included when creating a save. Loading a save onto a browser with unrelated progress requires confirmation and replaces the active local profile.

The game can reopen offline after the first online visit finishes caching its files. Each answer is queued locally, then uploaded automatically on reconnection, when the tab becomes visible, or via **立即同步**. The backend applies each operation once, keeps the best chapter and boss scores, and tracks the last answer in server application order. A subject reset discards earlier-generation offline operations for that subject. Each private code grants read and write access to its save, so store it like a password. There is no email recovery.
