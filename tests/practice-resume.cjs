const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { chromium, webkit, devices } = require('playwright');
const bank = require(process.cwd() + '/site/data/questions.json');
const { units } = require(process.cwd() + '/site/data/korean-subunits.json');
const formats = {
  '.html': 'text/html',
  '.css': 'text/css',
  '.js': 'text/javascript',
  '.webp': 'image/webp',
};
const chromiumOptions = process.env.CHROMIUM_EXECUTABLE_PATH
  ? { executablePath: process.env.CHROMIUM_EXECUTABLE_PATH }
  : {};
const prefix = 'exam-quest:practice:v1:';
const ids = bank
  .filter((q) => q.subject === 'science' && q.options)
  .slice(0, 30)
  .map((q) => q.id);
const blank = {
  xp: 70,
  attempts: 30,
  correct: 7,
  last: Object.fromEntries(ids.map((id) => [id, false])),
  stars: { 1: 2 },
  boss: null,
};
const get = (p, key) =>
  p.evaluate((key) => JSON.parse(localStorage.getItem(key)), key);
const progress = (p) => get(p, 'exam-quest:v1:science');
const session = (p, key) => get(p, prefix + key);
const waitQuestion = (p) => p.locator('.quiz h1').waitFor();
async function choose(p, q, correct = true) {
  const option = correct ? q.answer : q.options.find((o) => o !== q.answer);
  const index = await p
    .locator('.answer')
    .evaluateAll(
      (nodes, value) =>
        nodes.findIndex((n) => n.lastChild.textContent === value),
      option,
    );
  assert(index >= 0);
  await p.locator('.answer').nth(index).click();
  await p.locator('.next').waitFor();
}
(async () => {
  const isWebKit = process.env.BROWSER === 'webkit';
  const type = isWebKit ? webkit : chromium;
  const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'exam-resume-'));
  const options = {
    ...devices[isWebKit ? 'iPhone 13' : 'Pixel 7'],
    ...(isWebKit ? {} : { ...chromiumOptions, args: ['--no-sandbox'] }),
  };
  let unavailable = false;
  let published = bank;
  const server = http.createServer(async (request, response) => {
    if (unavailable) return response.destroy();
    const pathname = new URL(request.url, 'http://localhost').pathname;
    if (pathname === '/data/questions.json') {
      response.setHeader('content-type', 'application/json');
      response.setHeader('cache-control', 'max-age=86400');
      response.end(JSON.stringify(published));
      return;
    }
    const file = pathname === '/' ? 'index.html' : pathname.slice(1);
    try {
      response.setHeader(
        'content-type',
        formats[path.extname(file)] ?? 'application/json',
      );
      response.end(await fs.readFile(path.join('site', file)));
    } catch {
      response.statusCode = 404;
      response.end();
    }
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}/`;
  let c;
  try {
    c = await type.launchPersistentContext(tmp, options);
    let p = c.pages()[0];
    await p.goto(base);
    await p.waitForFunction(() => navigator.serviceWorker.controller !== null);
    await p.evaluate(
      (value) =>
        localStorage.setItem('exam-quest:v1:science', JSON.stringify(value)),
      blank,
    );
    await p.goto(base + '#science/review');
    await p.reload();
    await waitQuestion(p);
    let previous;
    for (let i = 0; i < 12; i++) {
      const saved = await session(p, 'science:review::');
      const q = bank.find((q) => q.id === saved.questions[i].id);
      await choose(p, q);
      if (i === 11) previous = await progress(p);
      await p.locator('.next').click();
    }
    const saved = await session(p, 'science:review::');
    assert.equal(saved.index, 12);
    assert.equal(saved.attempts.length, 12);
    const order = saved.orders[saved.questions[12].id];
    await c.close();
    c = await type.launchPersistentContext(tmp, options);
    p = c.pages()[0];
    await p.goto(base + '#science/review');
    await p.getByText('12 / 30 題 · 答對 12 · 答錯 0').waitFor();
    await p.locator('#continue-practice').click();
    await p.getByText('第 13 / 30 題').waitFor();
    assert.deepEqual(
      await p
        .locator('.answer')
        .evaluateAll((nodes) => nodes.map((n) => n.lastChild.textContent)),
      order,
    );
    const q = bank.find((q) => q.id === saved.questions[12].id);
    await choose(p, q);
    const after = await progress(p);
    assert.equal(after.xp, previous.xp + 15);
    await p.reload();
    await p.locator('#continue-practice').click();
    await p.locator('.feedback.correct').waitFor();
    assert.deepEqual(await progress(p), after);
    assert.equal((await session(p, 'science:review::')).attempts.length, 13);
    await p.locator('.next').click();
    await p.getByText('第 14 / 30 題').waitFor();
    // Independent chapter, boss, and Korean unit sessions.
    const routes = [
      'science/level/1',
      'chinese-history/level/1',
      'english/boss',
      'ces/level/1',
      'korean/unit/' + units[0].id,
      'korean/unit/' + units[1].id,
    ];
    for (const route of routes) {
      await p.goto(base + '#' + route);
      await waitQuestion(p);
    }
    for (const route of routes) {
      await p.goto(base + '#' + route);
      await p.locator('#continue-practice').click();
      await waitQuestion(p);
      if (route.startsWith('science/')) continue;
      const [subject, mode, level = ''] = route.split('/');
      const record = await session(
        p,
        [subject, mode, level, ''].map(encodeURIComponent).join(':'),
      );
      const question = bank.find((q) => q.id === record.questions[0].id);
      if (question.options) {
        await choose(p, question);
      } else {
        await p.locator('#response').fill(question.answer);
        await p.locator('#written-answer button').click();
        await p.locator('#self-correct').click();
        await p.locator('.next').waitFor();
      }
      await p.reload();
      await p.locator('#continue-practice').click();
      await p.locator('.feedback.correct').waitFor();
    }
    await p.goto(base + '#science/review');
    p.once('dialog', (d) => d.dismiss());
    await p.locator('#restart-practice').click();
    await p.getByText('13 / 30 題 · 答對 13 · 答錯 0').waitFor();
    assert.deepEqual(await progress(p), after);
    // Force real network failures at the server, avoiding engine-specific offline emulation.
    await p.waitForFunction(() => navigator.serviceWorker.controller !== null);
    unavailable = true;
    await p.reload();
    await p.locator('#continue-practice').click();
    await p.getByText('第 14 / 30 題').waitFor();
    unavailable = false;

    // Serve the updated bank at the same URL with the existing worker and profile.
    const offlineSession = await session(p, 'science:review::');
    const removed = offlineSession.questions[13].id;
    const changed = offlineSession.questions[14].id;
    published = bank
      .filter((q) => q.id !== removed)
      .map((q) =>
        q.id === changed
          ? { ...q, question: q.question + ' [test revision]' }
          : q,
      );
    published.push({
      ...bank.find((q) => q.id === removed),
      id: 'science-test-only-added',
    });
    await p.reload();
    await p.getByText(/題庫已更新/).waitFor();
    await p.locator('#continue-practice').click();
    await p.getByText('第 16 / 30 題').waitFor();
    assert.equal((await session(p, 'science:review::')).skipped, 2);
    assert.deepEqual(await progress(p), after);
    published = bank;

    const browser = await type.launch(
      isWebKit ? {} : { ...chromiumOptions, args: ['--no-sandbox'] },
    );
    try {
      const blocked = await browser.newContext();
      await blocked.addInitScript(() => {
        Object.defineProperty(window, 'localStorage', {
          get() {
            throw new Error('Storage blocked');
          },
        });
      });
      const blockedPage = await blocked.newPage();
      await blockedPage.goto(base + '#science/level/1');
      await blockedPage.getByText(/瀏覽器無法儲存進度/).waitFor();
      await blockedPage.getByRole('link', { name: '← 科學' }).click();
      await blockedPage.locator('a[href="#science/level/1"]').click();
      await blockedPage.locator('#continue-practice').click();
      await waitQuestion(blockedPage);
      await blocked.close();
    } finally {
      await browser.close();
    }
    await p.goto(base + '#science/review');
    await p.reload();
    p.once('dialog', (d) => d.accept());
    await p.locator('#restart-practice').click();
    await waitQuestion(p);
    assert.equal((await session(p, 'science:review::')).index, 0);
    assert.deepEqual(await progress(p), after);
    await p.evaluate(
      (key) => localStorage.setItem(key, '{broken'),
      prefix + 'science:level:2:',
    );
    await p.goto(base + '#science/level/2');
    await p.getByRole('heading', { name: '無法讀取練習存檔' }).waitFor();
    console.log(
      'PASS: ' +
        (isWebKit ? 'mobile WebKit' : 'mobile Chromium') +
        ' persistent-profile reopen at 13/30, shuffle, feedback refresh without duplicate XP, five subjects/subunits/boss/short practice, restart cancel/confirm, legacy progress, offline, bank additions/removals/edits, corrupt storage.',
    );
  } finally {
    if (c) await c.close();
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
    await fs.rm(tmp, { recursive: true, force: true });
  }
})().catch((e) => {
  console.error(e);
  if (process.env.GITHUB_ACTIONS) {
    const details = String(e.stack ?? e)
      .replace(/%/g, '%25')
      .replace(/\r/g, '%0D')
      .replace(/\n/g, '%0A');
    console.log(`::error title=Practice acceptance failure::${details}`);
  }
  process.exit(1);
});
