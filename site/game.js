import { applyAnswer, blank, initCloud } from './cloud-save.js';

const historyArt = [
  'mongolian_grasslands_adventure', 'yuan_imperial_palace_celebration',
  'imperial_government_district_in_motion', 'multicultural_silk_road_marketplace',
  'chinese_inventions_workshop_adventure', 'yuan_festival_celebration_spectacular',
];
const worlds = {
  'chinese-history': {
    title: '中國歷史', english: 'Chinese History', lang: 'zh-Hant', color: 'red',
    art: 'floating_chinese_imperial_island',
    levels: ['蒙古的崛起', '元朝的建立', '統治政策', '民族關係', '重要發明西傳', '元代娛樂與文化'],
  },
  english: {
    title: '英文', english: 'English', lang: 'en', color: 'violet', art: 'english-island',
    levels: ['Unit 1 · Present, Past & Future', 'Unit 2 · Present Perfect & Past Perfect',
      'Unit 4 · Conditionals (Types 0–2)', 'Unit 19 · Connectives'],
  },
};
const islands = [
  ['chinese-history', '中國歷史', 21, 26, 'red'],
  ['english', '英文', 79, 24, 'violet'],
  ['maths', '數學', 14, 56, 'yellow'],
  ['science', '科學', 86, 56, 'teal'],
  ['chinese', '中文', 26, 81, 'lime'],
  ['future', '未來', 73, 83, 'violet'],
  ['rewards', '寶箱', 50, 56, 'yellow'],
];
const chapterPositions = [[22, 33], [67, 23], [45, 45], [78, 53], [25, 62], [59, 71]];
const app = document.querySelector('#app');
const key = subject => `exam-quest:v1:${subject}`;
const art = name => `./assets/${name}.webp`;
const stars = (count = 0) => '★'.repeat(count) + '☆'.repeat(3 - count);
const escape = value => String(value).replace(/[&<>"']/g, c => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[c]));
const shuffle = values => {
  const result = [...values];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
};

let persistent = true;
const progress = Object.fromEntries(Object.keys(worlds).map(subject => {
  try {
    return [subject, { ...blank(), ...JSON.parse(localStorage.getItem(key(subject))) }];
  } catch {
    persistent = false;
    return [subject, blank()];
  }
}));
let banks;
let round;
let cloud;

function save(subject) {
  try {
    localStorage.setItem(key(subject), JSON.stringify(progress[subject]));
  } catch {
    persistent = false;
  }
}

function render(markup, focus = true) {
  app.innerHTML = markup + (persistent ? '' :
    '<p class="notice" role="status">瀏覽器無法儲存進度。此分頁關閉或重新載入後，進度將會消失。</p>');
  if (focus) {
    const heading = app.querySelector('h1');
    heading.tabIndex = -1;
    heading.focus();
    window.scrollTo(0, 0);
  }
}

function hotspot(label, x, y, color, destination, extra = '') {
  return `<a class="hotspot ${color}" style="--x:${x}%;--y:${y}%" href="${destination}" ${extra}>${label}</a>`;
}

function taskStatus(subject) {
  const saved = progress[subject];
  const chapters = worlds[subject].levels.map((_, i) => Object.hasOwn(saved.stars, i + 1));
  const boss = saved.boss !== null;
  return { chapters, boss, count: chapters.filter(Boolean).length + Number(boss), total: chapters.length + 1 };
}

function badges(subject) {
  const saved = progress[subject];
  const { count, total } = taskStatus(subject);
  // The existing 5 XP streak bonus records whether the player ever reached three in a row.
  return [
    { title: '初戰告捷', symbol: '✦', goal: '答對第一題', earned: saved.correct > 0 },
    { title: '三連擊', symbol: '⚡', goal: '連續答對三題', earned: saved.xp > saved.correct * 10 },
    { title: '浮島通關', symbol: '★', goal: '完成本科所有關卡和 Boss', earned: count === total },
  ];
}

function completedIslands() {
  return Object.keys(worlds).filter(subject => {
    const tasks = taskStatus(subject);
    return tasks.count === tasks.total;
  });
}

function rewards(focus) {
  const total = Object.keys(worlds).length;
  const cleared = completedIslands().length;
  const unlocked = cleared === total;
  render(`
    <a class="back" href="#home">← 世界地圖</a>
    <section class="reward-scene">
      <h1>浮島寶箱</h1>
      <p>完成每科所有關卡及 Boss，即可打開寶箱。</p>
      <div class="treasure" aria-hidden="true"><i></i><b>◆</b></div>
      <p class="reward-count">已通關 ${cleared} / ${total} 科</p>
      <progress value="${cleared}" max="${total}" aria-label="已通關科目"></progress>
      ${unlocked ? '<button type="button" class="primary" id="open-treasure" aria-expanded="false" aria-controls="certificate">打開寶箱</button>' : '<p>寶箱尚未解鎖</p>'}
      ${unlocked ? `<article class="certificate" id="certificate" tabindex="-1" hidden>
        <img src="${art('quest-icon')}" alt="">
        <h2>浮島探險家</h2>
        <p>完成中國歷史及英文嘅全部關卡同 Boss 挑戰。</p>
        <button type="button" id="print-certificate">列印或儲存證書 PDF</button>
      </article>` : ''}
    </section>
    <section class="reward-trail" aria-label="科目通關進度">
      ${Object.entries(worlds).map(([subject, world]) => {
        const tasks = taskStatus(subject);
        return `<details class="trail-stop" ${tasks.count < tasks.total ? 'open' : ''}>
          <summary><strong>${world.title}</strong><span>${tasks.count} / ${tasks.total} 個任務完成</span></summary>
          <ul>${world.levels.map((title, i) => `<li><a href="#${subject}/level/${i + 1}"><span lang="${world.lang}">${escape(title)}</span><span>${tasks.chapters[i] ? '✓ 已完成' : '開始 →'}</span></a></li>`).join('')}
          <li><a href="#${subject}/boss"><span>終極 Boss</span><span>${tasks.boss ? '✓ 已完成' : '開始 →'}</span></a></li></ul>
        </details>`;
      }).join('')}
    </section>`, focus);
  if (unlocked) {
    app.querySelector('#open-treasure').onclick = event => {
      const certificate = app.querySelector('#certificate');
      event.currentTarget.setAttribute('aria-expanded', 'true');
      app.querySelector('.treasure').classList.add('is-open');
      certificate.hidden = false;
      certificate.focus();
      event.currentTarget.disabled = true;
    };
    app.querySelector('#print-certificate').onclick = () => window.print();
  }
}

function home(focus) {
  const cleared = completedIslands();
  render(`
    <section class="world-scene" aria-labelledby="world-title">
      <div class="hero">
        <h1 id="world-title">浮島溫習大冒險</h1>
        <p>選一座浮島，開始你的溫習旅程。</p>
      </div>
      <div class="world-map">
        <img width="1672" height="941" src="${art('vibrant_floating_islands_learning_map')}" alt="六座學習島環繞中央廣場的浮島地圖">
        ${islands.map(([id, label, x, y, color]) => hotspot(cleared.includes(id) ? `${label} ✓` : label, x, y, color,
          worlds[id] || id === 'rewards' ? `#${id}` : `#soon/${id}`,
          id === 'rewards' ? `aria-label="浮島寶箱，已通關 ${cleared.length} 科"` :
            worlds[id] ? `aria-label="${label}${cleared.includes(id) ? '，已通關' : ''}"` :
              `aria-label="${label}，即將開放"`)).join('')}
      </div>
      <nav class="destinations" aria-label="可探索的科目">
        ${Object.entries(worlds).map(([id, world]) => `
          <a class="destination ${world.color}" href="#${id}">
            <span><strong>${world.title}</strong><small>${taskStatus(id).count} / ${taskStatus(id).total} 任務 · ${progress[id].xp} XP</small></span>
            <b aria-hidden="true">→</b>
          </a>`).join('')}
      </nav>
      <a class="reward-link" href="#rewards">浮島寶箱 · ${cleared.length} / ${Object.keys(worlds).length} 科已通關 →</a>
      <p class="upcoming">即將開放 · 數學、科學、中文及未來科目</p>
    </section>`, focus);
}

function missed(subject) {
  return banks[subject].filter(question => progress[subject].last[question.id] === false);
}

function subjectMap(subject, focus) {
  const world = worlds[subject];
  const saved = progress[subject];
  const wrong = missed(subject).length;
  const tasks = taskStatus(subject);
  const isHistory = subject === 'chinese-history';
  render(`
    <a class="back" href="#home">← 世界地圖</a>
    <div class="subject-scene ${world.color}">
    <section class="subject-hero">
      <div>
        <p class="eyebrow" lang="en">${world.english}</p>
        <h1>${world.title}</h1>
        <p class="island-intro">選擇島上的關卡，開始探索。</p>
        <p class="chips"><span>${saved.xp} XP</span><span>${tasks.count} / ${tasks.total} 任務完成</span></p>
      </div>
      <div class="subject-art">
        <img src="${art(world.art)}" alt="${isHistory ? '由草原、宮殿和市集組成的中國歷史島' : '有書本與字母的英文浮島'}">
        ${isHistory ? chapterPositions.map(([x, y], i) => hotspot(tasks.chapters[i] ? '✓' : i + 1, x, y,
          ['lime', 'red', 'yellow', 'teal', 'yellow', 'violet'][i], `#${subject}/level/${i + 1}`,
          `aria-label="第 ${i + 1} 關 ${world.levels[i]}${tasks.chapters[i] ? '，已完成' : ''}"`)).join('') : ''}
      </div>
    </section>
    <section class="chapter-route" aria-labelledby="chapter-heading">
      <h2 id="chapter-heading">島上路線</h2>
      <div class="level-grid">
        ${world.levels.map((title, i) => `
          <a class="level ${['red', 'yellow', 'lime', 'teal', 'violet', 'red'][i]}" href="#${subject}/level/${i + 1}">
            <span class="level-stop" aria-hidden="true">${tasks.chapters[i] ? '✓' : i + 1}</span>
            ${isHistory ? `<img src="${art(historyArt[i])}" alt="">` : ''}
            <div class="level-title"><h3 lang="${world.lang}">${escape(title)}</h3>
              <span class="stars" aria-label="${saved.stars[i + 1] || 0} 顆星（共 3 顆）">${stars(saved.stars[i + 1])}</span></div>
            ${tasks.chapters[i] ? '<span class="level-complete"><span aria-hidden="true">✓</span> 完成</span>' : ''}
          </a>`).join('')}
      </div>
    </section>
    </div>
    <section class="challenge" aria-labelledby="challenge-title">
      <img src="${art(isHistory ? 'chinese_history_decorative_elements' : world.art)}" alt="">
      <div><h2 id="challenge-title">終極 Boss</h2>${tasks.boss ? '<span class="task-done">✓ 已完成</span>' : ''}<p>從本科所有關卡抽出 20 題。${saved.boss === null ? '' : ` 最佳成績 ${saved.boss}%。`}</p></div>
      <a class="button primary" href="#${subject}/boss">挑戰 Boss →</a>
    </section>
    <div class="actions">
      <a class="button" href="#${subject}/review">錯題重練（${wrong}）</a>
      <a class="button" href="#${subject}/report">學習報告</a>
    </div>`, focus);
}

function start(subject, mode, level, questions = null) {
  const bank = banks[subject];
  const pool = questions ?? {
    level: () => bank.filter(q => q.level === level),
    boss: () => shuffle(bank).slice(0, 20),
    review: () => missed(subject),
  }[mode]();
  if (!pool.length) {
    render(`<a class="back" href="#${subject}">← 返回科目</a>
      <div class="card"><h1>暫時沒有錯題</h1><p>曾答錯而仍未答對的題目會在這裏出現。</p></div>`);
    return;
  }
  round = {
    subject, mode, level, pool, questions: shuffle(pool), index: 0, score: 0, streak: 0, wrong: [],
    generation: cloud.generation(subject), connected: cloud.connected,
  };
  play();
}

function roundTitle({ subject, mode, level }) {
  if (mode === 'level') return worlds[subject].levels[level - 1];
  return mode === 'boss' ? '終極 Boss' : '錯題重練';
}

function play() {
  const current = round;
  const { subject, questions, index, mode, level } = current;
  const world = worlds[subject];
  const q = questions[index];
  const options = shuffle(q.options);
  const image = subject === 'chinese-history' && mode !== 'boss' ? historyArt[q.level - 1] :
    subject === 'chinese-history' ? 'chinese_history_decorative_elements' : world.art;
  render(`
    <a class="back" href="#${subject}">← ${world.title}</a>
    <div class="quiz-layout ${world.color}">
      <section class="card quiz">
        <p class="eyebrow" lang="${mode === 'level' ? world.lang : 'zh-Hant'}">${escape(roundTitle(current))}</p>
        <div class="quiz-meta"><span>第 ${index + 1} / ${questions.length} 題</span>
          <span id="score-line">${progress[subject].xp} XP · 連對 ${current.streak} 題</span></div>
        <progress value="${index}" max="${questions.length}" aria-label="已完成題目"></progress>
        <h1 lang="${world.lang}">${escape(q.question)}</h1>
        <div class="answers" lang="${world.lang}">
          ${options.map((option, i) => `<button class="answer" type="button"><span aria-hidden="true">${'ABCD'[i]}</span>${escape(option)}</button>`).join('')}
        </div>
        <div id="feedback"></div>
      </section>
      <aside class="quiz-art ${world.color}"><img src="${art(image)}" alt=""></aside>
    </div>`);
  const buttons = [...app.querySelectorAll('.answer')];
  let answered = false;
  buttons.forEach((button, i) => button.addEventListener('click', async () => {
    if (answered || current !== round) return;
    if (current.connected !== cloud.connected || current.generation !== cloud.generation(subject)) {
      start(subject, mode, level);
      return;
    }
    answered = true;
    const correct = options[i] === q.answer;
    const score = current.score + Number(correct);
    const streak = correct ? current.streak + 1 : 0;
    const earnedBefore = badges(subject);
    const operation = {
      kind: 'answer', subject, generation: current.generation, question: q.id, correct,
      xp: correct ? (streak >= 3 ? 15 : 10) : 0,
    };
    const rating = index + 1 === questions.length ? roundRating({ score, questions }) : null;
    if (rating) {
      if (mode === 'level') Object.assign(operation, { chapter: level, rating: rating.stars });
      if (mode === 'boss') operation.boss = rating.percent;
    }
    if (cloud.connected) {
      try {
        await cloud.record(operation);
      } catch {
        answered = false;
        if (current === round) app.querySelector('#feedback').textContent = '未能儲存答案，請檢查瀏覽器儲存空間後再試。';
        return;
      }
    } else {
      applyAnswer(progress[subject], operation);
      save(subject);
    }
    if (current !== round) return;
    current.score = score;
    current.streak = streak;
    if (!correct) current.wrong.push(q);
    buttons.forEach((option, j) => {
      option.disabled = true;
      if (options[j] === q.answer) option.classList.add('correct');
      else if (i === j) option.classList.add('incorrect');
    });
    app.querySelector('progress').value = index + 1;
    app.querySelector('#score-line').textContent = `${progress[subject].xp} XP · 連對 ${current.streak} 題`;
    const feedback = app.querySelector('#feedback');
    const newlyEarned = badges(subject).filter((badge, index) => badge.earned && !earnedBefore[index].earned);
    feedback.innerHTML = `${rating ? `<section class="stage-complete" tabindex="-1" aria-labelledby="stage-complete-title">
      <h2 id="stage-complete-title">✓ ${mode === 'level' ? '關卡完成' : '任務完成'}</h2>
      ${resultSummary(rating, score, questions.length)}
    </section>` : ''}
    <div class="feedback ${correct ? 'correct' : 'incorrect'}" tabindex="-1">
      <strong>${correct ? '答對了！' : '答錯了。正確答案是 '}<span lang="${world.lang}">${correct ? '' : escape(q.answer)}</span></strong>
      ${correct ? `<span class="xp-reward">+${operation.xp} XP</span>` : ''}
      <p lang="${world.lang}">${escape(q.explanation)}</p>
      ${newlyEarned.map(badge => `<span class="earned-badge">${badge.symbol} 解鎖徽章 · ${badge.title}</span>`).join('')}</div>
      ${persistent ? '' : '<p class="notice">進度只會暫存在此分頁。</p>'}
      <button class="primary next">${rating ? '查看詳情' : '下一題'} →</button>`;
    const target = feedback.firstElementChild;
    target.focus({ preventScroll: true });
    target.scrollIntoView({ block: 'nearest' });
    feedback.querySelector('button').onclick = () => {
      current.index++;
      if (current.index === questions.length) finish(current);
      else play();
    };
  }));
}

function roundRating({ score, questions }) {
  const percent = Math.round(score / questions.length * 100);
  return { percent, stars: percent === 100 ? 3 : percent >= 80 ? 2 : percent >= 60 ? 1 : 0 };
}

function resultSummary(rating, score, total) {
  return `<div class="result-summary">
    <div><div class="result-score">${rating.percent}%</div><span>答對 ${score} / ${total} 題</span></div>
    <div><div class="stars" aria-hidden="true">${stars(rating.stars)}</div><span>${rating.stars} / 3 顆星</span></div>
  </div>`;
}

function finish(current) {
  const { subject, mode, level, pool, score, questions, wrong } = current;
  const rating = roundRating(current);
  const world = worlds[subject];
  render(`<a class="back" href="#${subject}">← ${world.title}</a>
    <section class="card results">
      <p class="eyebrow" lang="${mode === 'level' ? world.lang : 'zh-Hant'}">${escape(roundTitle(current))}</p>
      <h1>${mode === 'level' ? '關卡完成' : '任務完成'}</h1>
      ${resultSummary(rating, score, questions.length)}
      <p class="result-xp">累積 ${progress[subject].xp} XP</p>
      <div class="actions">
        ${completedIslands().length === Object.keys(worlds).length ? '<a class="button primary" href="#rewards">領取浮島大獎 →</a>' : ''}
        <button class="primary" id="again">再挑戰</button>
        ${wrong.length ? '<button id="retry">重練本輪錯題</button>' : ''}
        <a class="button" href="#${subject}/report">學習報告</a></div>
    </section>
    ${wrong.length ? `<section class="review-list"><h2>本輪錯題</h2>${wrong.map(q => `
      <article class="card"><h3 lang="${world.lang}">${escape(q.question)}</h3>
      <p>答案 <strong lang="${world.lang}">${escape(q.answer)}</strong></p>
      <p lang="${world.lang}">${escape(q.explanation)}</p></article>`).join('')}</section>` : ''}`);
  app.querySelector('#again').onclick = () => start(subject, mode, level, mode === 'boss' ? null : pool);
  const retry = app.querySelector('#retry');
  if (retry) retry.onclick = () => start(subject, 'review', null, wrong);
}

function progressCard(subject) {
  const world = worlds[subject];
  const saved = progress[subject];
  const unique = banks[subject].filter(q => Object.hasOwn(saved.last, q.id)).length;
  const accuracy = saved.attempts ? `${Math.round(saved.correct / saved.attempts * 100)}%` : '—';
  return `
    <section class="card report-card ${world.color}">
      <h2>${world.title}</h2>
      <dl class="stats">
        <div><dt>已作答題目</dt><dd>${unique}/${banks[subject].length}</dd></div>
        <div><dt>累積作答</dt><dd>${saved.attempts}</dd></div>
        <div><dt>累積正確率</dt><dd>${accuracy}</dd></div>
        <div><dt>待重溫</dt><dd>${missed(subject).length}</dd></div>
        <div><dt>經驗值</dt><dd>${saved.xp} XP</dd></div>
        <div><dt>Boss 最佳</dt><dd>${saved.boss === null ? '—' : `${saved.boss}%`}</dd></div>
      </dl>
      <h3>徽章</h3>
      <ul class="badge-list">${badges(subject).map(badge => `<li class="${badge.earned ? 'earned' : ''}">
        <span aria-hidden="true">${badge.symbol}</span><div><strong>${badge.title}</strong><small>${badge.earned ? '已解鎖' : badge.goal}</small></div></li>`).join('')}</ul>
      <ul class="report-levels">${world.levels.map((title, index) => `
        <li><span lang="${world.lang}">${escape(title)}</span>
        <span class="stars" aria-label="${saved.stars[index + 1] || 0} 顆星（共 3 顆）">${stars(saved.stars[index + 1])}</span></li>`).join('')}</ul>
      <div class="actions"><a class="button" href="#${subject}/review">錯題重練</a>
        <button data-reset="${subject}">重設${world.title}進度</button></div>
    </section>`;
}

function report(subject, focus) {
  render(`<a class="back" href="#${subject || 'home'}">← ${subject ? worlds[subject].title : '世界地圖'}</a>
    <h1>學習進度</h1><div class="report-grid">${(subject ? [subject] : Object.keys(worlds)).map(progressCard).join('')}</div>`, focus);
  app.querySelectorAll('[data-reset]').forEach(button => {
    button.onclick = async () => {
      const id = button.dataset.reset;
      if (!window.confirm(`確定重設${worlds[id].title}的全部學習進度？`)) return;
      if (cloud.connected) {
        button.disabled = true;
        try {
          await cloud.record({ kind: 'reset', subject: id, generation: cloud.generation(id) });
        } catch {
          button.disabled = false;
          window.alert('未能儲存重設，請檢查瀏覽器儲存空間後再試。');
          return;
        }
      } else {
        progress[id] = blank();
        save(id);
      }
      if (button.isConnected) report(subject, true);
    };
  });
}

function route(focus = true) {
  round = null;
  const [subject, mode, rawLevel] = location.hash.slice(1).split('/');
  if (subject === 'rewards') return rewards(focus);
  if (subject === 'progress') return report(null, focus);
  if (subject === 'soon') {
    const island = islands.find(([id]) => id === mode && !worlds[id] && id !== 'rewards');
    if (island) return render(`<a class="back" href="#home">← 世界地圖</a>
      <div class="card"><h1>${island[1]}島即將開放</h1><p>可先前往中國歷史或英文島溫習。</p>
      <div class="actions"><a class="button" href="#chinese-history">中國歷史</a>
      <a class="button" href="#english">英文</a></div></div>`, focus);
  }
  if (!Object.hasOwn(worlds, subject)) return home(focus);
  if (mode === 'report') return report(subject, focus);
  const level = Number(rawLevel);
  if (mode === 'boss' || mode === 'review' ||
      (mode === 'level' && Number.isInteger(level) && level >= 1 && level <= worlds[subject].levels.length)) {
    return start(subject, mode, level);
  }
  subjectMap(subject, focus);
}

try {
  const response = await fetch('./data/questions.json');
  if (!response.ok) throw new Error(`Question bank HTTP ${response.status}`);
  const bank = await response.json();
  banks = Object.fromEntries(Object.keys(worlds).map(subject => [subject, bank.filter(q => q.subject === subject)]));
  cloud = initCloud({
    getProgress: () => progress,
    onProgress: snapshot => {
      let changed = false;
      for (const [subject, record] of Object.entries(snapshot)) {
        if (JSON.stringify(progress[subject]) === JSON.stringify(record.progress)) continue;
        progress[subject] = record.progress;
        changed = true;
      }
      if (cloud && changed && !round) route(false);
    },
  });
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('./offline.js').catch(() => {});
  window.addEventListener('hashchange', () => route());
  route(false);
} catch (error) {
  console.error(error);
  render('<section class="card"><h1>無法載入題庫</h1><p>請透過網站伺服器開啟遊戲，然後重新載入。</p><a class="button" href="./">重新載入</a></section>', false);
}
