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
