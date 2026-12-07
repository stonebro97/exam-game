const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const http = require('node:http');
const path = require('node:path');
const { chromium } = require('playwright');
const { PGlite } = require('@electric-sql/pglite');

const migrations = [
  '202612060001_cloud_saves.sql',
  '202612060002_four_subject_cloud_saves.sql',
  '202612060003_expanded_question_ids.sql',
  '202612070004_science_cloud_progress.sql',
];
const bank = require('../site/data/questions.json');
const cloudKey = 'exam-quest:cloud:v1';
const scienceKey = 'exam-quest:v1:science';
const localScience = {
  xp: 30,
  attempts: 4,
  correct: 3,
  stars: { 1: 2 },
  last: { 'science-air-n': false },
  boss: null,
};
const formats = {
  '.html': 'text/html',
  '.css': 'text/css',
  '.js': 'text/javascript',
  '.webp': 'image/webp',
};

async function browserTest(db, origin) {
  const executablePath = process.env.CHROMIUM_EXECUTABLE_PATH;
  const browser = await chromium.launch({
    executablePath,
    args: ['--no-sandbox'],
  });
  const first = await browser.newContext();
  const second = await browser.newContext();
  const a = await first.newPage();
  const b = await second.newPage();
  const waitScience = (page, attempts, generation = 0) =>
    page.waitForFunction(
      ({ cloudKey, attempts, generation }) => {
        const state = JSON.parse(localStorage.getItem(cloudKey));
        const science = state?.confirmed.science;
        return (
          science?.progress.attempts === attempts &&
          science.generation === generation &&
          !state.pending.length
        );
      },
      { cloudKey, attempts, generation },
    );
  async function answer(page, correct = true) {
    const prompt = await page.locator('.quiz h1').innerText();
    const q = bank.find(
      (question) =>
        question.subject === 'science' && question.question === prompt,
    );
    const option = correct
      ? q.answer
      : q.options.find((value) => value !== q.answer);
    const buttons = page.locator('.answer');
    const index = await buttons.evaluateAll(
      (nodes, value) =>
        nodes.findIndex((node) => node.lastChild.textContent === value),
      option,
    );
    assert(index >= 0);
    await buttons.nth(index).click();
    await page.locator('.next').waitFor();
  }
  async function sync(page) {
    await page.locator('#open-cloud').click();
    await page.locator('#cloud-sync').click();
  }

  try {
    await a.goto(origin);
    await a.evaluate(
      ({ scienceKey, localScience }) =>
        localStorage.setItem(scienceKey, JSON.stringify(localScience)),
      { scienceKey, localScience },
    );
    await a.reload();
    await a.locator('#open-cloud').click();
    await a.locator('#cloud-create').click();
    await a.locator('#cloud-sync').waitFor();
    const code = await a.locator('#cloud-code').inputValue();
    await a.locator('#cloud-close').click();
    await a.goto(origin + '/#science/level/1');
    await answer(a);
    assert.equal(
      await a.evaluate(
        (key) => JSON.parse(localStorage.getItem(key)).attempts,
        scienceKey,
      ),
      5,
    );
    assert.equal(
      await a.evaluate(
        (key) => JSON.parse(localStorage.getItem(key)).confirmed.science,
        cloudKey,
      ),
      undefined,
    );
    await a.goto(origin + '/#science');

    await db.exec(
      await fs.readFile(
        path.join('supabase/migrations', migrations[3]),
        'utf8',
      ),
    );
    await sync(a);
    await waitScience(a, 5);
    await a.locator('#cloud-close').click();
    await a.goto(origin + '/#science/level/1');
    await a.locator('#continue-practice').click();
    await a.locator('.feedback.correct').waitFor();
    await a.reload();
    await a.locator('#continue-practice').click();
    await a.locator('.feedback.correct').waitFor();
    await a.goto(origin + '/#science');
    await sync(a);
    await waitScience(a, 5);
    await a.locator('#cloud-close').click();

    await b.goto(origin);
    await b.evaluate(
      ({ scienceKey, localScience }) => {
        localStorage.setItem(
          scienceKey,
          JSON.stringify({
            ...localScience,
            attempts: 2,
            correct: 1,
            xp: 10,
            stars: { 1: 3 },
          }),
        );
      },
      { scienceKey, localScience },
    );
    await b.reload();
    await b.locator('#open-cloud').click();
    await b.locator('#cloud-input').fill(code);
    await b.getByRole('button', { name: '載入存檔' }).click();
    await waitScience(b, 7);
    await b.locator('#cloud-close').click();
    await b.goto(origin + '/#science/level/2');
    await b.waitForFunction(() => navigator.serviceWorker.controller !== null);
    await second.setOffline(true);
    await answer(b, false);
    await b.reload();
    await b.locator('#continue-practice').click();
    await b.locator('.feedback.incorrect').waitFor();
    await second.setOffline(false);
    await sync(b);
    await waitScience(b, 8);
    await b.locator('#cloud-close').click();

    await a.goto(origin + '/#science/report');
    await sync(a);
    await waitScience(a, 8);
    await a.locator('#cloud-close').click();
    a.once('dialog', (dialog) => dialog.accept());
    await a.locator('[data-reset="science"]').click();
    await sync(a);
    await waitScience(a, 0, 1);
    await sync(b);
    await waitScience(b, 0, 1);
    const resetState = await b.evaluate(
      (key) => JSON.parse(localStorage.getItem(key)),
      cloudKey,
    );
    assert.equal(resetState.confirmed.english.generation, 0);
    assert.equal(resetState.confirmed.science.progress.attempts, 0);
    console.log(
      'PASS: two Chromium profiles; old server fallback, legacy upgrade, resume during import without duplicate XP, conflicting local imports, offline queue/reconnect, Science reset isolation.',
    );
  } finally {
    await browser.close();
  }
}

(async () => {
  const db = new PGlite();
  await db.exec('CREATE ROLE anon; CREATE ROLE authenticated;');
  for (const migration of migrations.slice(0, 3)) {
    await db.exec(
      await fs.readFile(path.join('supabase/migrations', migration), 'utf8'),
    );
  }
  let origin;
  const server = http.createServer(async (req, res) => {
    try {
      const pathname = new URL(req.url, origin).pathname;
      if (pathname === '/rest/v1/rpc/exam_quest_sync') {
        let input = '';
        for await (const chunk of req) input += chunk;
        const { save_code, initial_progress, operations } = JSON.parse(input);
        const result = await db.query(
          'select public.exam_quest_sync($1, $2::jsonb, $3::jsonb) as save',
          [
            save_code,
            initial_progress === null ? null : JSON.stringify(initial_progress),
            JSON.stringify(operations),
          ],
        );
        res.setHeader('content-type', 'application/json');
        res.end(JSON.stringify(result.rows[0].save));
        return;
      }
      if (pathname === '/cloud-config.json') {
        res.setHeader('content-type', 'application/json');
        res.end(
          JSON.stringify({ url: origin, key: 'sb_publishable_test_only' }),
        );
        return;
      }
      const name = pathname === '/' ? 'index.html' : pathname.slice(1);
      res.setHeader(
        'content-type',
        formats[path.extname(name)] ?? 'application/json',
      );
      res.end(await fs.readFile(path.join('site', name)));
    } catch (error) {
      console.error(error.message);
      res.statusCode = 500;
      res.end();
    }
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  origin = 'http://127.0.0.1:' + server.address().port;
  try {
    await browserTest(db, origin);
  } finally {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
    await db.close();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
