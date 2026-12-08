const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { chromium, webkit, devices } = require('playwright');
const bytes = fs.readFileSync('site/data/questions.json');
const bank = JSON.parse(bytes);
const questions = bank.filter(q => q.id.startsWith('science-visual-'));
const assets = new Set();
const model = q => q.circuit ? { edges: q.circuit.model, direction: q.circuit.current?.modelDirection } :
  { ...q.graph.axes, points: q.graph.points, line: q.graph.line };
const name = i => String.fromCharCode(65 + i % 4) + (1 + Math.floor(i / 4));
const levelUrl = q => '#science/related/' + q.id;

(async () => {
  assert.deepEqual(bytes, fs.readFileSync('data/questions.json'));
  for (const q of questions) {
    assert.ok(q.knowledgeId && q.sourceReference.pdfPages.length && q.explanation && q.stepByStepExplanation.length);
    assert.ok(q.memoryTips.length && q.commonMistakes.length && q.relatedPracticeIds.every(id => bank.some(item => item.id === id)));
    if (q.options) assert.ok(q.options.every(option => q.optionExplanations[option]) && q.options.includes(q.answer));
    for (const {src, alt} of [q.circuitDiagram, ...Object.values(q.optionDiagrams ?? {})].filter(Boolean)) {
      assert.ok(alt && fs.existsSync('site/' + src));
      assert.ok(fs.readFileSync('site/offline.js', 'utf8').includes('./' + src));
      assets.add(src);
    }
  }
  const code = fs.readFileSync('site/science-visual.js', 'utf8');
  const {gradeVisual} = await import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'));
  for (const q of questions.filter(x => x.circuit || x.graph)) {
    const answer = model(q);
    assert.equal(gradeVisual(q, answer), true, q.id);
    if (q.circuit) {
      const mirrored = n => n - n % 4 + 3 - n % 4;
      assert.equal(gradeVisual(q, { ...answer, edges: answer.edges.map(e => ({ ...e, a: mirrored(e.a), b: mirrored(e.b) })) }), true);
      assert.equal(gradeVisual(q, { ...answer, edges: answer.edges.slice(1) }), false);
      const flipped = part => answer.edges.map(e => e.part === part ? { ...e, a:e.b, b:e.a } : e);
      assert.equal(gradeVisual(q, { ...answer, edges: flipped('C1') }), false, 'correct topology but wrong battery polarity');
      if (q.circuit.current) {
        assert.equal(gradeVisual(q, { ...answer, direction: 'backward' }), false);
        assert.equal(gradeVisual(q, { edges: flipped('L1'), direction: 'backward' }), true);
      }
      if (q.circuit.parts.V1) {
        assert.equal(gradeVisual(q, { ...answer, edges: flipped('V1') }), false, 'reversed voltmeter');
        assert.equal(gradeVisual(q, { ...answer, edges: answer.edges.filter(e => e.part !== 'wire' || e.a !== 2 || e.b !== 3) }), false);
      }
    } else {
      assert.equal(gradeVisual(q, { ...answer, line:'straight' }), false);
      assert.equal(gradeVisual(q, { ...answer, y:answer.x }), false);
      assert.equal(gradeVisual(q, { ...answer, y: q.graph.axisChoices.find(axis => axis.startsWith('電流') && axis !== answer.y) }), false);
      assert.equal(gradeVisual(q, { ...answer, points:answer.points.slice(1) }), false);
      assert.equal(gradeVisual(q, { ...answer, points:answer.points.map(([x,y]) => [x + .5,y + q.graph.tolerance[1]/2]) }), true);
      assert.equal(gradeVisual(q, { ...answer, points:answer.points.map(([x,y]) => [x + 4,y]) }), false);
    }
  }

  let offline = false;
  const formats = { '.js':'text/javascript', '.css':'text/css', '.html':'text/html', '.svg':'image/svg+xml', '.webp':'image/webp' };
  const server = http.createServer((req, res) => {
    if (offline) return res.destroy();
    const pathname = new URL(req.url, 'http://localhost').pathname;
    const file = path.join('site', pathname === '/' ? 'index.html' : pathname);
    try {
      res.setHeader('Content-Type', formats[path.extname(file)] ?? 'application/json');
      res.end(fs.readFileSync(file));
    } catch { res.writeHead(404).end(); }
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const isWebKit = process.env.BROWSER === 'webkit';
  const options = { ...(process.env.CHROMIUM_EXECUTABLE_PATH && !isWebKit ? { executablePath:process.env.CHROMIUM_EXECUTABLE_PATH } : {}) };
  let browser;
  try {
    browser = await (isWebKit ? webkit : chromium).launch(options);
    const context = await browser.newContext(devices[isWebKit ? 'iPhone 13' : 'Pixel 7']);
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const base = 'http://127.0.0.1:' + server.address().port + '/';
    await page.goto(base);
    await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
    await page.evaluate(() => localStorage.setItem('exam-quest:v1:science', JSON.stringify({
      xp:70, attempts:12, correct:7, last:{'science-l10-core-01':false}, stars:{ 10:2 }, boss:null,
    })));
    const read = () => page.evaluate(() => JSON.parse(localStorage.getItem('exam-quest:v1:science')));
    const goto = async q => {
      await page.goto(base + levelUrl(q));
      await page.locator('.quiz h1').getByText(q.question, {exact:true}).waitFor();
    };
    const select = (field, value) => page.locator('#visual-task select[name="' + field + '"]').selectOption({ label:value });
    await page.goto(base + '#science/level/10');
    await page.getByRole('heading',{ name:/轉畫成電路圖/ }).waitFor();
    await page.locator('img.science-diagram').evaluate(img => img.decode());
    await select('part','C1 · 電池');
    const circuitBoard = page.locator('.visual-board svg');
    const {width,height} = await circuitBoard.boundingBox();
    for (const y of [36,108]) {
      await circuitBoard.tap({ position:{x:36/384*width,y:y/220*height} });
    }
    await page.getByRole('status').filter({hasText:'C1 A1 → A2'}).waitFor();
    await page.locator('#visual-submit').click();
    await page.getByText(/欠缺元件/).waitFor();

    const place = async ({part,a,b}) => {
      const partField = page.locator('[name="part"]');
      const choice = part === 'wire' ? '導線' : await partField.locator('option').filter({ hasText: part + ' · ' }).textContent();
      await select('part', choice);
      await select('a', name(a));
      await select('b', name(b));
      await page.locator('#visual-add').click();
    };

    for (const q of questions.filter(x => x.options)) {
      await goto(q);
      const images = page.locator('.quiz .science-diagram');
      for (const image of await images.all()) {
        await image.evaluate(img => img.decode());
        assert.ok(await image.getAttribute('alt'));
      }
      const buttons = page.locator('.answer');
      const index = await buttons.evaluateAll((nodes, answer) => nodes.findIndex(button =>
        [...button.childNodes].some(node => node.nodeType === Node.TEXT_NODE && node.textContent === answer)), q.answer);
      assert.notEqual(index, -1);
      await buttons.nth(index).click();
      await page.getByText('答對了！', {exact:true}).waitFor();
      assert.equal(await page.locator('.explanation-details dl dd').count(), q.options.length);
    }

    for (const q of questions.filter(x => x.circuit)) {
      await goto(q);
      const solution = model(q);
      if (q.circuit.current) await select('direction','第一端 → 第二端');
      await place(solution.edges[0]);
      if (q.circuit.parts.V1) {
        await page.reload();
        await page.locator('#continue-practice').click();
        assert.match(await page.locator('#visual-status').textContent(), /C1 A1 → A2/);
      }
      for (const edge of solution.edges.slice(1)) await place(edge);
      await page.locator('#visual-submit').click();
      await page.getByText('答對了！', {exact:true}).waitFor();
      await page.getByText('圖解參考答案', {exact:true}).waitFor();
    }
    const graph = questions.find(q => q.graph && q.graph.max[1] === 1);
    await goto(graph);
    await select('x', graph.graph.axes.x);
    await select('y', graph.graph.axes.y);
    const plot = page.locator('.visual-board svg');
    // Plot the first point by touch. The other coordinates use the accessible alternative.
    const [x,y] = graph.graph.points[0];
    const rect = await plot.boundingBox();
    await plot.tap({ position:{x:(44 + x * 3.1)*rect.width/380,y:(202 - y*180)*rect.height/250} });
    const plotted = await page.locator('#visual-status').textContent();
    const match = plotted.match(/^\(([\d.]+), ([\d.]+)\)$/);
    assert.ok(match, 'touch adds a point');
    assert.ok(Math.abs(Number(match[1]) - x) <= graph.graph.tolerance[0]);
    assert.ok(Math.abs(Number(match[2]) - y) <= graph.graph.tolerance[1]);
    await page.reload();
    await page.locator('#continue-practice').click();
    assert.equal(await page.locator('#visual-status').textContent(), plotted);
    for (const [x,y] of graph.graph.points.slice(1)) {
      await page.locator('[name=px]').fill(String(x));
      await page.locator('[name=py]').fill(String(y));
      await page.locator('#visual-add').click();
    }
    await select('line', '平滑曲線');
    assert.match(await page.locator('.visual-board .plot-line').getAttribute('d'), /C/);
    await page.locator('#visual-submit').click();
    await page.getByText('答對了！', {exact:true}).waitFor();
    const after = await read();
    assert.equal(after.last[graph.id], true);
    assert.equal(after.last['science-l10-core-01'], false);
    assert.equal(after.stars[10], 2);
    offline = true;
    await page.reload();
    await page.locator('#continue-practice').click();
    await page.getByText('答對了！', {exact:true}).waitFor();
    assert.deepEqual(await read(), after);
    for (const src of assets) assert.equal(await page.evaluate(async s => (await fetch(s)).ok, src), true);
    offline = false;

    const wrong = questions.find(q => q.graph && q !== graph);
    await goto(wrong);
    await page.locator('[name=px]').fill('1');
    await page.locator('[name=py]').fill('1');
    await page.locator('#visual-add').click();
    await page.locator('#visual-submit').click();
    await page.getByText('請用平滑曲線連接各點。').waitFor();
    assert.equal((await read()).last[wrong.id], false);

    for (const width of [390,768,1440]) {
      await page.setViewportSize({width,height:900});
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'overflow at ' + width);
    }
    assert.deepEqual(errors, []);
    console.log(`PASS: ${questions.length} visual questions, ${assets.size} offline assets, topology/polarity/current, graph touch/keyboard and tolerance, draft and feedback resume, XP, wrong answers and responsive layout (${isWebKit ? 'WebKit' : 'Chromium'}).`);
  } finally {
    await browser?.close();
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
  }
})().catch(error => {
  console.error(error);
  if (process.env.GITHUB_ACTIONS) {
    console.log('::error title=Science visual test::' + String(error.stack ?? error).replace(/%/g,'%25').replace(/\r/g,'%0D').replace(/\n/g,'%0A'));
  }
  process.exit(1);
});
