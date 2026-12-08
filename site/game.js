import { bindVisual, isVisualTask } from './science-visual.js';
import { sessionKey, persistSession, restoreSession, removeSession } from './practice-session.js';
import { illustration } from './artwork.js';
import { escape, answerControls, answerDetails, bindControls, bindKoreanAudio, stopKoreanAudio, gradeAnswer, questionMaterial } from './question-types.js';
import { applyAnswer, blank, cloudSubjects, initCloud } from './cloud-save.js';

const historyArt = [
  'mongolian_grasslands_adventure', 'yuan_imperial_palace_celebration',
  'imperial_government_district_in_motion', 'multicultural_silk_road_marketplace',
  'chinese_inventions_workshop_adventure', 'yuan_festival_celebration_spectacular',
  'tang-island', 'tang-island', 'five-dynasties-island', 'song-island',
  'history-level-11', 'song-island', 'song-island',
];
const historyGallery = [
  ['history-level-12', '五代十國浮島'], ['character-mongol-rider', '蒙古騎士'],
  ['character-scholar', '文人'], ['prop-palace', '宮殿'], ['prop-pavilion', '亭台'],
  ['prop-junk', '帆船'], ['prop-market-stall', '市集'], ['prop-great-wall', '長城'],
  ['prop-bronze-ding', '青銅鼎'], ['prop-terracotta-and-ding', '兵馬俑與青銅鼎'],
  ['chinese_history_decorative_elements', '節慶紋飾'],
];
const heroSizes = '(max-width: 650px) calc(100vw - 32px), (max-width: 1272px) 52vw, 580px';
const quizSizes = '(max-width: 650px) calc(100vw - 32px), 400px';
const worlds = {
  'chinese-history': {
    title: '中國歷史', english: 'Chinese History', lang: 'zh-Hant', color: 'red',
    art: 'history-island', alt: '有宮殿、騎士、帆船和市集的中國歷史浮島',
    levels: ['蒙古的崛起', '元朝的建立', '統治政策', '民族關係', '重要發明西傳', '元代娛樂與文化', '唐朝建國與盛世', '安史之亂與唐亡', '五代十國與北宋建立',
      '宋初集權與王安石變法', '宋代商業與海外貿易', '宋與遼夏金及蒙古', '宋代香港'],
  },
  english: {
    title: '英文', english: 'English', lang: 'en', color: 'violet', art: 'english-island', alt: '有書本、英文字母和倫敦地標的英文浮島',
    levels: ['Unit 1 · Present, Past & Future', 'Unit 2 · Present Perfect & Past Perfect',
      'Unit 4 · Conditionals (Types 0–2)', 'Unit 19 · Connectives'],
  },
  ces: {
    title: '公民、經濟與社會', english: 'Citizenship, Economics and Society', lang: 'zh-Hant',
    color: 'lime', art: 'ces-island', alt: '有香港地標、交通和社區活動的公經社浮島',
    levels: ['2.1 跨越成長挑戰', '2.2 香港特區的管治'],
  },
  science: {
    title: '科學', english: 'Science', lang: 'zh-Hant', color: 'teal',
    art: 'science-island', alt: '有實驗儀器、行星和火箭的科學浮島', partial: true,
    levels: [
      '7.1 空氣', '7.2 光合作用', '7.3 呼吸作用', '7.4 植物的氣體交換',
      '7.5 動物的氣體交換', '7.6 大自然中氧和二氧化碳的平衡', '7.7 空氣質素',
      '8.1 簡單電路', '8.2 電流', '8.3 電壓', '8.4 電阻', '8.5 電路（串聯與並聯）', '8.6 家居用電',
    ],
  },
  korean: {
    title: '韓文', english: 'Korean', lang: 'zh-Hant',
    color: 'teal', art: 'korean-island', alt: '有韓文字母、傳統建築和美食的韓文浮島',
    levels: ['第 1 課 · 自我介紹與身分', '第 2 課 · 物件、位置與購物'],
  },
};
const islands = [
  ['english', '英文', 19, 26, 'violet'],
  ['science', '科學', 83, 26, 'teal'],
  ['ces', '公經社', 15, 68, 'lime'],
  ['korean', '韓文', 84, 68, 'teal'],
  ['chinese-history', '中國歷史', 47, 85, 'red'],
  ['rewards', '寶箱', 49, 49, 'yellow'],
];
const comingSoon = {
  maths: { title: '數學', color: 'yellow' },
};
const rewardSubjects = ['chinese-history', 'english', 'ces', 'korean'];
const chapterPositions = [[35, 44], [56, 23], [79, 33], [83, 57], [67, 79], [23, 70]];
const app = document.querySelector('#app');
const key = subject => `exam-quest:v1:${subject}`;
const stars = (count = 0) => '★'.repeat(count) + '☆'.repeat(3 - count);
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
let koreanUnits = [];
const covered = (subject, pool) => pool.filter(q => Object.hasOwn(progress[subject].last, q.id)).length;
const unitPool = unit => banks.korean.filter(q => unit.questionIds.includes(q.id));
const unitStars = unit => { const pool = unitPool(unit); const n = pool.filter(q => progress.korean.last[q.id] === true).length; return pool.length ? Math.floor(3*n/pool.length) : 0; };
function shortPool(subject, pool, size = 10) {
  const last = progress[subject].last;
  const rank = q => !Object.hasOwn(last,q.id) ? 0 : last[q.id] === false ? 1 : 2;
  const pending = shuffle(pool).sort((a,b) => rank(a) - rank(b));
  if (subject === 'science' && pending.length) {
    const visual = pending.findIndex(q => rank(q) === rank(pending[0]) && isVisualTask(q));
    if (visual > 0) pending.unshift(...pending.splice(visual, 1));
  }
  const out = []; const variant = q => q.variant || q.id.replace(/-(mc|listening|listen|dictation|reading)$/,'');
  while(pending.length && out.length<size) { const i = pending.findIndex(q=>!out.length || variant(q)!==variant(out.at(-1))); if(i<0) break; out.push(pending.splice(i,1)[0]); }
  return out;
}
let levelCounts;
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
  stopKoreanAudio();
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

function levelReady(subject, level) {
  return (levelCounts[subject].get(level) ?? 0) > 0;
}

function cloudConnected(subject) {
  return cloud?.supports(subject) ?? false;
}

function taskStatus(subject) {
  const saved = progress[subject];
  const world = worlds[subject];
  const available = world.levels.map((_, i) => levelReady(subject, i + 1));
  const chapters = available.map((ready, i) => ready && Object.hasOwn(saved.stars, i + 1));
  const boss = !world.partial && saved.boss !== null;
  return { available, chapters, boss, count: chapters.filter(Boolean).length + Number(boss),
    total: available.filter(Boolean).length + Number(!world.partial) };
}

function badges(subject) {
  const saved = progress[subject];
  const { count, total } = taskStatus(subject);
  // The existing 5 XP streak bonus records whether the player ever reached three in a row.
  return [
    { title: '初戰告捷', symbol: '✦', goal: '答對第一題', earned: saved.correct > 0 },
    { title: '三連擊', symbol: '⚡', goal: '連續答對三題', earned: saved.xp > saved.correct * 10 },
    worlds[subject].partial
      ? { title: '完成開放章節', symbol: '★', goal: '完成目前所有開放章節', earned: total > 0 && count === total }
      : { title: '浮島通關', symbol: '★', goal: '完成本科所有關卡和 Boss', earned: count === total },
  ];
}

function completedIslands() {
  return rewardSubjects.filter(subject => {
    const tasks = taskStatus(subject);
    return tasks.count === tasks.total;
  });
}

function rewards(focus) {
  const total = rewardSubjects.length;
  const cleared = completedIslands().length;
  const unlocked = cleared === total;
  render(`
    <a class="back" href="#home">← 世界地圖</a>
    <section class="reward-scene">
      <h1>浮島寶箱</h1>
      <p>完成中史、英文、公經社及韓文的所有關卡和 Boss，即可打開寶箱。</p>
      <div class="treasure" aria-hidden="true"><i></i><b>◆</b></div>
      <p class="reward-count">已通關 ${cleared} / ${total} 科</p>
      <progress value="${cleared}" max="${total}" aria-label="已通關科目"></progress>
      ${unlocked ? '<button type="button" class="primary" id="open-treasure" aria-expanded="false" aria-controls="certificate">打開寶箱</button>' : '<p>寶箱尚未解鎖</p>'}
      ${unlocked ? `<article class="certificate" id="certificate" tabindex="-1" hidden>
        ${illustration('character-student-reading', { sizes: '104px' })}
        <h2>浮島探險家</h2>
        <p>完成中史、英文、公經社及韓文嘅全部關卡同 Boss 挑戰。</p>
        <button type="button" id="print-certificate">列印或儲存證書 PDF</button>
      </article>` : ''}
    </section>
    <section class="reward-trail" aria-label="科目通關進度">
      ${rewardSubjects.map(subject => {
        const world = worlds[subject];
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
        ${illustration('world-map', {
          alt: '英文、科學、公經社、韓文和中國歷史浮島環繞中央寶箱',
          sizes: '(max-width: 1082px) calc(100vw - 32px), 1050px',
          priority: true,
        })}
        ${islands.map(([id, label, x, y, color]) => hotspot(cleared.includes(id) ? `${label} ✓` : comingSoon[id] ? `${label}<small>即將開放</small>` : label, x, y, color,
          worlds[id] || id === 'rewards' ? `#${id}` : `#soon/${id}`,
          id === 'rewards' ? `aria-label="浮島寶箱，已通關 ${cleared.length} 科"` :
            worlds[id] ? `aria-label="${label}${cleared.includes(id) ? '，已通關' : ''}"` :
              `aria-label="${label}，即將開放"`)).join('')}
      </div>
      <nav class="destinations" aria-label="可探索的科目">
        ${Object.entries(worlds).map(([id, world]) => `
          <a class="destination ${world.color}" href="#${id}">
            <span><strong>${world.title}</strong><small>${taskStatus(id).count} / ${taskStatus(id).total} ${world.partial ? '開放章節' : '任務'} · ${progress[id].xp} XP</small></span>
            <b aria-hidden="true">→</b>
          </a>`).join('')}
      </nav>
      <a class="reward-link" href="#rewards">浮島寶箱 · ${cleared.length} / ${rewardSubjects.length} 科已通關 →</a>
      <p class="upcoming">即將開放 · <a href="#soon/maths">數學</a></p>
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
        <p class="chips"><span>${saved.xp} XP</span><span>${banks[subject].length} 題</span><span>${tasks.count} / ${tasks.total} ${world.partial ? '開放章節已完成' : '任務完成'}</span></p>
        ${world.partial ? '<p class="notice science-scope">部分考試範圍 · 目前只有標示開放的章節可練習。解說及來源為初步整理，手寫答案尚未全部核對。</p>' : ''}
        ${subject === 'science' && !cloudConnected(subject) ? '<p class="science-storage">科學進度只儲存在此裝置。</p>' : ''}
      </div>
      <div class="subject-art">
        ${illustration(world.art, { alt: world.alt, sizes: heroSizes, priority: true })}
        ${isHistory ? chapterPositions.map(([x, y], i) => hotspot(tasks.chapters[i] ? '✓' : i + 1, x, y,
          ['lime', 'red', 'yellow', 'teal', 'yellow', 'violet'][i], `#${subject}/level/${i + 1}`,
          `aria-label="第 ${i + 1} 關 ${world.levels[i]}${tasks.chapters[i] ? '，已完成' : ''}"`)).join('') : ''}
      </div>
    </section>
    <section class="chapter-route" aria-labelledby="chapter-heading">
      <h2 id="chapter-heading">島上路線</h2>
      <div class="level-grid">
        ${world.levels.map((title, i) => {
          const ready = tasks.available[i];
          const color = ['red', 'yellow', 'lime', 'teal', 'violet'][i % 5];
          const row = `
            <span class="level-stop" aria-hidden="true">${tasks.chapters[i] ? '✓' : i + 1}</span>
            ${illustration(chapterArt(subject, i + 1), { sizes: '(max-width: 420px) 72px, 112px', lazy: i >= 4 })}
            <div class="level-title"><h3 lang="${world.lang}">${escape(title)}</h3>
              ${ready ? `<small class="chapter-question-count">${covered(subject, banks[subject].filter(q => q.level === i + 1))}/${levelCounts[subject].get(i + 1)} 題已作答</small> <span class="stars" aria-label="${saved.stars[i + 1] || 0} 顆星（共 3 顆）">${stars(saved.stars[i + 1])}</span>` : ''}</div>
            ${tasks.chapters[i] ? '<span class="level-complete"><span aria-hidden="true">✓</span> 完成</span>' : ''}`;
          return ready
            ? `<a class="level ${color}" href="#${subject}/level/${i + 1}">${row}</a>`
            : `<div class="level ${color} level-locked">${row}<span class="coming-soon">即將開放</span></div>`;
        }).join('')}
      </div>
    </section>
    </div>
    ${subject === 'korean' ? koreanUnits.map(unit => `<section class="card"><h3>${escape(unit.id + ' · ' + unit.title)}</h3><p>${covered(subject,unitPool(unit))}/${unitPool(unit).length} 題已作答 · ${stars(unitStars(unit))}</p><a class="button" href="#korean/unit/${unit.id}">開始／繼續練習</a></section>`).join('') + [1,2].map(level=>`<a class="button" href="#korean/chapterboss/${level}">第 ${level} 課 Boss（20題）</a>`).join('') : ''}
    ${world.partial ? '<p class="notice">終極 Boss 及模擬試卷會在考試範圍準備完成後開放。</p>' : `<section class="challenge" aria-labelledby="challenge-title">
      ${illustration(isHistory ? 'yuan-island' : world.art, { sizes: '96px', lazy: true })}
      <div><h2 id="challenge-title">終極 Boss</h2>${tasks.boss ? '<span class="task-done">✓ 已完成</span>' : ''}<p>從本科所有關卡抽出 20 題。${saved.boss === null ? '' : ` 最佳成績 ${saved.boss}%。`}</p></div>
      <a class="button primary" href="#${subject}/boss">挑戰 Boss →</a>
    </section>`}
    <div class="actions">
      <a class="button" href="#${subject}/review">錯題重練（${wrong}）</a>
      ${world.partial ? '' : `<a class="button" href="#${subject}/exam">模擬試卷</a>`}
      <a class="button" href="#${subject}/report">學習報告</a>
    </div>
    ${isHistory ? `<details class="history-gallery">
      <summary>中國歷史島插畫圖鑑</summary>
      <div class="gallery-grid">${historyGallery.map(([name, label]) => `<figure>
        ${illustration(name, { sizes: '144px', lazy: true })}
        <figcaption>${label}</figcaption>
      </figure>`).join('')}</div>
    </details>` : ''}`, focus);
}

function sampleSubject(bank) {
  const shuffled = shuffle(bank);
  const types = [...new Set(shuffled.map(q => q.type))];
  const levels = [...new Set(shuffled.map(q => q.level))];
  return [...new Set([
    ...types.map(type => shuffled.find(q => q.type === type)),
    ...levels.map(level => shuffled.find(q => q.level === level)),
    ...shuffled,
  ])].slice(0, 20);
}

function checkpoint(current) {
  if (!persistSession(current.key, current)) persistent = false;
}

function transactionId() {
  if (crypto.randomUUID) return crypto.randomUUID();
  // Local practice also works on origins without the secure-context UUID API.
  return [...crypto.getRandomValues(new Uint8Array(16))].map(byte => byte.toString(16).padStart(2, '0')).join('');
}

function start(subject, mode, level, questions = null, fresh = false) {
  const bank = banks[subject];
  const id = sessionKey(subject, mode, level, mode === 'related' ? questions?.[0]?.id : '');
  const saved = fresh ? null : restoreSession(id, bank);
  if (saved && saved.phase !== 'complete') {
    if (!saved.corrupt) migrateScienceSession(saved);
    const sameSave = !saved.corrupt && sameGeneration(saved);
    const changed = !saved.corrupt && (saved.questions.some(q => q.unavailable) || saved.retry?.unavailable);
    const answered = saved.corrupt ? 0 : Math.min(saved.questions.length,
      saved.index + Number(['feedback', 'exam-answer'].includes(saved.phase) && !saved.retry));
    render(`<a class="back" href="#${subject}">← ${worlds[subject].title}</a>
      <section class="card resume-card"><h1>${saved.corrupt ? '無法讀取練習存檔' : '繼續上次練習'}</h1>
      <h2>${escape(roundTitle({subject, mode, level}))}</h2>
      ${saved.corrupt ? '<p>本輪存檔有問題，其他學習進度仍可使用。</p>' :
        `<p>${answered} / ${saved.questions.length} 題 · 答對 ${saved.score} · 答錯 ${saved.wrongCount}</p>`}
      ${changed ? '<p class="notice">題庫已更新。已移除或更改的題目會略過，已儲存的成績會保留。</p>' : ''}
      ${!saved.corrupt && !sameSave ? '<p class="notice">進度已重設或切換存檔。請重新開始本輪。</p>' : ''}
      <div class="actions">${sameSave ? '<button id="continue-practice" class="primary">繼續</button>' : ''}
        <button id="restart-practice">重新開始</button></div></section>`);
    const resume = app.querySelector('#continue-practice');
    if (resume) resume.onclick = () => { round = saved; resumeRound(saved); };
    app.querySelector('#restart-practice').onclick = () => {
      if (!window.confirm('重新開始本輪練習？已儲存的 XP、星星和錯題會保留。')) return;
      removeSession(id);
      start(subject, mode, level, questions, true);
    };
    return;
  }
  const pool = questions ?? {
    level: () => bank.filter(q => q.level === level),
    boss: () => sampleSubject(bank),
    exam: () => sampleSubject(bank),
    review: () => missed(subject),
  }[mode]();
  if (!pool.length) {
    render(`<a class="back" href="#${subject}">← 返回科目</a>
      <div class="card"><h1>暫時沒有錯題</h1><p>曾答錯而仍未答對的題目會在這裏出現。</p></div>`);
    return;
  }
  const practice = mode === 'level' || mode === 'unit';
  round = {
    key: id, subject, mode, level, pool,
    questions: practice ? shortPool(subject, pool) : mode === 'chapterboss' ? shortPool(subject, pool, 20) : shuffle(pool),
    index: 0, score: 0, wrongCount: 0, streak: 0, wrong: [], skipped: 0,
    retries: [], retry: null, responses: [], attempts: [], orders: {}, phase: 'question', token: transactionId(),
    createdAt: Date.now(), generation: progressGeneration(subject), connected: cloudConnected(subject),
  };
  play();
}

function resumeRound(current) {
  if (current.phase === 'exam-submit' || current.phase === 'exam-grade') return examSubmission(current);
  if (current.index >= current.questions.length) return finish(current);
  const q = current.retry ?? current.questions[current.index];
  if (!q.unavailable) return play();
  if (current.phase === 'feedback' && current.feedback.operation && !current.feedback.awarded) {
    return storeAnswers(current, [current.feedback.operation]).then(() => {
      if (current === round) nextQuestion(current);
    }).catch(() => window.alert('未能儲存答案，請再試。'));
  }
  if (!current.retry && !['feedback', 'exam-answer'].includes(current.phase)) current.skipped++;
  nextQuestion(current);
}

function roundTitle({ subject, mode, level }) {
  if (mode === 'unit') return koreanUnits.find(u=>u.id===level)?.title || '韓文練習';
  if (mode === 'chapterboss') return `第 ${level} 課 Boss`;
  if (mode === 'level') return worlds[subject].levels[level - 1];
  return { boss: '終極 Boss', review: '錯題重練', exam: '模擬試卷', related: '相關練習' }[mode];
}

function chapterArt(subject, level) {
  return (subject === 'chinese-history' ? historyArt[level - 1] : null) ?? worlds[subject].art;
}

function progressGeneration(subject) {
  return cloudConnected(subject) ? cloud.generation(subject) : progress[subject].generation ?? 0;
}

function migrateScienceSession(current) {
  if (current.subject !== 'science' || current.connected || !cloudConnected('science') ||
      cloud.generation('science') !== 0) return;
  let local;
  try { local = JSON.parse(localStorage.getItem(key('science'))); } catch { return; }
  if ((local?.generation ?? 0) !== current.generation) return;

  const receipts = local?.practiceReceipts?.[current.key] ?? [];
  if (current.feedback?.operation) {
    current.feedback.awarded = receipts.includes(current.feedback.operation.id);
    current.feedback.operation.generation = 0;
  }
  current.connected = true;
  current.generation = 0;
  checkpoint(current);
}

function sameGeneration(current) {
  const connected = cloudConnected(current.subject);
  return current.connected === connected && current.generation === progressGeneration(current.subject);
}

function operationFor(current, q, correct, streak) {
  return {
    id: current.token, kind: 'answer', subject: current.subject, generation: current.generation, question: q.id, correct,
    xp: correct ? (streak >= 3 ? 15 : 10) : 0,
  };
}

async function storeAnswers(current, operations) {
  if (!operations.length) return;
  if (cloudConnected(current.subject)) {
    await cloud.recordMany(operations, current.key);
  } else {
    const commit = () => {
      let currentProgress = progress[current.subject];
      try {
        currentProgress = JSON.parse(localStorage.getItem(key(current.subject))) ?? currentProgress;
      } catch { /* Keep the in-memory progress if browser storage is unavailable. */ }
      if ((currentProgress.generation ?? 0) !== current.generation) return;
      const receipts = currentProgress.practiceReceipts?.[current.key] ?? [];
      const fresh = operations.filter(op => !receipts.includes(op.id));
      const next = structuredClone(currentProgress);
      for (const operation of fresh) applyAnswer(next, operation);
      next.practiceReceipts = { ...next.practiceReceipts, [current.key]: [...receipts, ...fresh.map(op => op.id)].slice(-300) };
      try { localStorage.setItem(key(current.subject), JSON.stringify(next)); } catch { persistent = false; }
      progress[current.subject] = next;
    };
    if (navigator.locks && persistent) await navigator.locks.request('exam-quest:local:' + current.subject, commit);
    else commit();
  }
}

function questionDetails(q, selected) {
  const related = new Set(q.relatedPracticeIds ?? []);
  const questions = banks[q.subject].filter(item => related.has(item.id) && item.id !== q.id);
  return answerDetails(q, { selected, related: questions });
}

function focusFeedback(element) {
  element.focus({ preventScroll: true });
  element.scrollIntoView({ block: 'nearest' });
}

function nextQuestion(current) {
  if (!current.retry) current.index++;
  current.retry = null;
  current.phase = 'question';
  current.token = transactionId();
  delete current.feedback;
  delete current.selected;
  delete current.visualDraft;
  if (current.index === current.questions.length) {
    if (current.mode === 'exam') { current.phase = 'exam-submit'; examSubmission(current); }
    else finish(current);
    return;
  }
  if (current.retries[0]?.due <= current.index) current.retry = current.retries.shift().question;
  resumeRound(current);
}

function play() {
  const current = round;
  const { subject, questions, index, mode, level, retry } = current;
  const world = worlds[subject];
  const source = retry ?? questions[index];
  const order = current.orders[source.id] ??= source.options ? shuffle(source.options) :
    source.type === 'ordering' ? shuffle(source.answer) : null;
  const q = source.type === 'ordering' ? { ...source, shuffledOrder: order } : source;
  const options = q.options ? order : null;
  checkpoint(current);
  const exam = mode === 'exam';
  const finalQuestion = !retry && index + 1 === questions.length;
  render(`
    <a class="back" href="#${subject}">← ${world.title}</a>
    <div class="quiz-layout ${world.color}${isVisualTask(q) || q.optionDiagrams || q.circuitDiagram ? ' visual-quiz' : ''}">
      <section class="card quiz">
        <p class="eyebrow" lang="${mode === 'level' ? world.lang : 'zh-Hant'}">${escape(roundTitle(current))}</p>
        <div class="quiz-meta"><span>${retry ? '間隔重練' : `第 ${index + 1} / ${questions.length} 題`}</span>
          <span id="score-line">${exam ? '交卷後查看答案' : `${progress[subject].xp} XP · 連對 ${current.streak} 題`}</span></div>
        <progress value="${index}" max="${questions.length}" aria-label="已完成題目"></progress>
        <p class="question-topic">${escape(q.topic)} · ${escape(q.difficulty)}${world.partial ? ' · 部分考試範圍' : ''}</p>
        <h1 lang="${world.lang}">${escape(q.question)}</h1>
        ${questionMaterial(q)}
        ${answerControls(q, options, world.lang)}
        <div id="feedback"></div>
      </section>
      <aside class="quiz-art">${illustration(chapterArt(subject, q.level), { sizes: quizSizes })}</aside>
    </div>`);

  const feedback = app.querySelector('#feedback');
  let answering = false;
  let reviewShown = false;

  async function submit(answer, selfGrade) {
    if (answering || current !== round || (reviewShown && selfGrade === undefined)) return;
    if (!sameGeneration(current)) {
      route();
      return;
    }

    if (!exam && answer !== null && q.type === 'short-answer' && selfGrade === undefined) {
      current.selected = answer;
      current.phase = 'self-grade';
      checkpoint(current);
      showRubric(answer);
      return;
    }
    answering = true;
    stopKoreanAudio();
    if (exam) {
      current.responses.push({ q, answer });
      current.phase = 'exam-answer';
      checkpoint(current);
      showExamNext();
      return;
    }

    const skipped = answer === null;
    const correct = !skipped && (selfGrade ?? gradeAnswer(q, answer));
    const score = current.score + Number(correct && !retry);
    const streak = correct ? current.streak + 1 : 0;
    const skippedCount = current.skipped + Number(skipped && !retry);
    const operation = operationFor(current, q, correct, streak);
    const rating = finalQuestion ? roundRating({ score, questions, skipped: skippedCount }) : null;
    if (rating && !skippedCount) {
      if (mode === 'level' && current.pool.every(item => item.id === q.id || Object.hasOwn(progress[subject].last,item.id))) Object.assign(operation, { chapter: level, rating: rating.stars });
      if (mode === 'boss') operation.boss = rating.percent;
    }
    const earnedBefore = badges(subject);

    current.score = score;
    current.streak = streak;
    current.skipped = skippedCount;
    if (!correct && !skipped && !retry) current.wrongCount++;
    if (!correct && !skipped && !current.wrong.some(item => item.id === q.id)) current.wrong.push(source);
    if (!correct && !skipped && !retry && !['boss','chapterboss','level','unit'].includes(mode) && index + 4 < questions.length) {
      const variants = q.variant ? banks[subject].filter(item => item.variant === q.variant && item.id !== q.id) : [];
      current.retries.push({ due: index + 4, question: shuffle(variants)[0] ?? source });
    }
    current.attempts.push({ questionId: q.id, answer, correct, skipped, xpTransactionId: skipped ? null : operation.id });
    current.phase = 'feedback';
    current.feedback = { answer, skipped, correct, rating, operation: skipped ? null : operation, earnedBefore };
    checkpoint(current);
    await showFeedback();
  }

  function showRubric(answer) {
    reviewShown = true;
      feedback.innerHTML = `<div class="feedback" tabindex="-1">
        <strong>對照答案及評分提示</strong>
        ${questionDetails(q)}
        <p>你的答案 · ${escape(answer)}</p>
        <div class="actions"><button type="button" id="self-correct">符合要點</button>
          <button type="button" id="self-incorrect">需要重練</button></div>
      </div>`;
      app.querySelector('#written-answer').hidden = true;
      focusFeedback(feedback.firstElementChild);
      feedback.querySelector('#self-correct').onclick = () => submit(answer, true);
      feedback.querySelector('#self-incorrect').onclick = () => submit(answer, false);
  }

  function showExamNext() {
    for (const control of app.querySelectorAll('.quiz button, .quiz textarea, #visual-task')) control.disabled = true;
    feedback.innerHTML = `<button type="button" class="primary next">${finalQuestion ? '前往交卷' : '下一題'} →</button>`;
    feedback.firstElementChild.focus();
    feedback.firstElementChild.onclick = () => nextQuestion(current);
  }

  async function showFeedback() {
    const {answer, skipped, correct, rating, operation, earnedBefore, awarded} = current.feedback;
    for (const control of app.querySelectorAll('.quiz button, .quiz textarea, #visual-task')) control.disabled = true;
    if (operation && !awarded) {
      try {
        await storeAnswers(current, [operation]);
      } catch {
        if (current !== round) return;
        feedback.innerHTML = '<p role="alert">未能儲存答案。</p><button type="button">重試儲存</button>';
        feedback.querySelector('button').onclick = showFeedback;
        return;
      }
    }
    if (current !== round) return;
    const {score, streak, skipped: skippedCount} = current;
    app.querySelectorAll('.answer').forEach((button, i) => {
      if (options[i] === q.answer) button.classList.add('correct');
      else if (options[i] === answer) button.classList.add('incorrect');
    });
    app.querySelector('progress').value = index + Number(!retry);
    app.querySelector('#score-line').textContent = `${progress[subject].xp} XP · 連對 ${streak} 題`;
    const newlyEarned = badges(subject).filter((badge, i) => badge.earned && !earnedBefore[i].earned);
    feedback.innerHTML = `${rating ? `<section class="stage-complete" tabindex="-1" aria-labelledby="stage-complete-title">
      <h2 id="stage-complete-title">${completionTitle(current)}</h2>
      ${resultSummary(rating, score, questions.length - skippedCount)}
    </section>` : ''}
    <div class="feedback ${skipped ? '' : correct ? 'correct' : 'incorrect'}" tabindex="-1">
      <strong>${skipped ? '已略過' : correct ? '答對了！' : '答錯了。正確答案如下。'}</strong>
      ${correct ? `<span class="xp-reward">+${operation.xp} XP</span>` : ''}
      ${questionDetails(q, answer)}
      ${newlyEarned.map(badge => `<span class="earned-badge">${badge.symbol} 解鎖徽章 · ${badge.title}</span>`).join('')}</div>
      ${persistent ? '' : '<p class="notice">進度只會暫存在此分頁。</p>'}
      <button class="primary next">${rating ? '查看詳情' : '下一題'} →</button>`;
    focusFeedback(feedback.firstElementChild);
    feedback.querySelector('.next').onclick = () => nextQuestion(current);
  }

  if (isVisualTask(q)) {
    const locked = current.phase === 'feedback' || current.phase === 'exam-answer';
    bindVisual(app, q, submit, {
      locked, draft: locked ? current.feedback?.answer ?? current.responses.at(-1)?.answer : current.visualDraft,
      saveDraft: draft => { current.visualDraft = structuredClone(draft); checkpoint(current); },
    });
  }
  if (current.phase === 'feedback') return showFeedback();
  if (current.phase === 'exam-answer') return showExamNext();
  if (current.phase === 'self-grade') return showRubric(current.selected);
  if (!isVisualTask(q)) bindControls(app, q, options, submit);
  bindKoreanAudio(app, q, () => submit(null));
}

function examSubmission(current) {
  const { subject } = current;
  const responses = current.responses.filter(item => !item.q.unavailable);
  checkpoint(current);
  if (current.phase === 'exam-grade') return showGrading();
  render(`<a class="back" href="#${subject}">← 返回科目</a>
    <section class="card"><h1>交卷</h1><p>交卷後顯示答案和解說。簡答題須按評分提示自行核對。</p>
    <button type="button" class="primary" id="submit-exam">交卷並對答案</button></section>`);
  app.querySelector('#submit-exam').onclick = showGrading;

  function showGrading() {
    current.phase = 'exam-grade';
    checkpoint(current);
    render(`<a class="back" href="#${subject}">← 返回科目</a><h1>試卷答案</h1>
      <form id="exam-grading">${responses.map(({ q, answer }, i) => {
        const self = q.type === 'short-answer' && answer !== null;
        const verdict = answer === null ? '已略過' : self ? '請核對評分提示' : gradeAnswer(q, answer) ? '答對' : '答錯';
        return `<section class="card exam-answer">
          <h2 lang="${worlds[subject].lang}">${i + 1}. ${escape(q.question)}</h2>
          <p><strong>${verdict}</strong>${isVisualTask(q) ? '' : ' · 你的答案 ' + escape(Array.isArray(answer) ? answer.join(' → ') : answer ?? '—')}</p>
          ${questionDetails(q, answer)}
          ${self ? `<fieldset><legend>你的答案符合要點嗎？</legend>
            <label><input required type="radio" name="q${i}" value="yes"> 符合</label>
            <label><input type="radio" name="q${i}" value="no"> 需要重練</label>
          </fieldset>` : ''}
        </section>`;
      }).join('')}
      <button type="submit" class="primary">儲存成績</button><p role="alert"></p></form>`);
    app.querySelector('#exam-grading').onsubmit = async event => {
      event.preventDefault();
      const form = event.currentTarget;
      const button = form.querySelector('button');
      if (button.disabled) return;
      if (!sameGeneration(current)) {
        form.querySelector('[role="alert"]').textContent = '存檔已變更。請返回科目後重新作答。';
        return;
      }
      button.disabled = true;
      const grades = new FormData(form);
      const operations = current.examOperations ?? [];
      let streak = 0;
      if (!current.examOperations) for (const [i, { q, answer }] of responses.entries()) {
        if (answer === null) continue;
        const correct = q.type === 'short-answer' ? grades.get(`q${i}`) === 'yes' : gradeAnswer(q, answer);
        streak = correct ? streak + 1 : 0;
        operations.push({ ...operationFor(current, q, correct, streak), id: transactionId() });
      }
      current.examOperations = operations;
      checkpoint(current);
      try {
        await storeAnswers(current, operations);
      } catch {
        button.disabled = false;
        form.querySelector('[role="alert"]').textContent = '未能儲存答案，請再試。';
        return;
      }
      current.score = operations.filter(op => op.correct).length;
      current.skipped = current.questions.length - operations.length;
      current.wrong = operations.filter(op => !op.correct).map(op => banks[subject].find(q => q.id === op.question)).filter(Boolean);
      if (current === round) finish(current);
    };
  };
}

function completionTitle({ mode, skipped }) {
  if (skipped && mode !== 'exam') return '練習結束（有題目略過）';
  if (mode === 'level' || mode === 'unit') return '本輪練習完成';
  if (mode === 'exam') return '試卷完成';
  if (mode === 'related') return '練習完成';
  return '任務完成';
}

function roundRating({ score, questions, skipped = 0 }) {
  const total = questions.length - skipped;
  const percent = total ? Math.round(score / total * 100) : 0;
  return { percent, stars: percent === 100 ? 3 : percent >= 80 ? 2 : percent >= 60 ? 1 : 0 };
}

function resultSummary(rating, score, total) {
  return `<div class="result-summary">
    <div><div class="result-score">${rating.percent}%</div><span>答對 ${score} / ${total} 題</span></div>
    <div><div class="stars" aria-hidden="true">${stars(rating.stars)}</div><span>${rating.stars} / 3 顆星</span></div>
  </div>`;
}

function finish(current) {
  current.phase = 'complete';
  current.completedAt = Date.now();
  checkpoint(current);
  const { subject, mode, level, pool, score, questions, wrong, skipped } = current;
  const rating = roundRating(current);
  const world = worlds[subject];
  render(`<a class="back" href="#${subject}">← ${world.title}</a>
    <div class="quiz-layout result-layout ${world.color}">
    <section class="card results">
      <p class="eyebrow" lang="${mode === 'level' ? world.lang : 'zh-Hant'}">${escape(roundTitle(current))}</p>
      <h1>${completionTitle(current)}</h1>
      ${resultSummary(rating, score, questions.length - skipped)}
      <p class="result-xp">累積 ${progress[subject].xp} XP</p>
      <div class="actions">
        ${completedIslands().length === rewardSubjects.length ? '<a class="button primary" href="#rewards">領取浮島大獎 →</a>' : ''}
        <button class="primary" id="again">再挑戰</button>
        ${wrong.length ? '<button id="retry">重練本輪錯題</button>' : ''}
        <a class="button" href="#${subject}/report">學習報告</a></div>
    </section>
    <aside class="quiz-art">${illustration(subject === 'chinese-history' && mode === 'boss' ? 'yuan-island' :
      chapterArt(subject, mode === 'level' ? level : null), { sizes: quizSizes })}</aside>
    </div>
    ${wrong.length ? `<section class="review-list"><h2>本輪錯題</h2>${wrong.map(q => `
      <article class="card"><h3 lang="${world.lang}">${escape(q.question)}</h3>
      ${questionDetails(q)}</article>`).join('')}</section>` : ''}`);
  app.querySelector('#again').onclick = () => start(subject, mode, level, mode === 'boss' || mode === 'exam' ? null : pool.filter(q => !q.unavailable), true);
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
        ${world.partial ? `<div><dt>存檔</dt><dd>${cloudConnected(subject) ? '雲端同步' : '此裝置'}</dd></div>` :
          `<div><dt>Boss 最佳</dt><dd>${saved.boss === null ? '—' : `${saved.boss}%`}</dd></div>`}
      </dl>
      <h3>徽章</h3>
      <ul class="badge-list">${badges(subject).map(badge => `<li class="${badge.earned ? 'earned' : ''}">
        <span aria-hidden="true">${badge.symbol}</span><div><strong>${badge.title}</strong><small>${badge.earned ? '已解鎖' : badge.goal}</small></div></li>`).join('')}</ul>
      <ul class="report-levels">${world.levels.map((title, index) => `
        <li><span lang="${world.lang}">${escape(title)}</span>
        ${levelReady(subject, index + 1) ? `<span class="stars" aria-label="${saved.stars[index + 1] || 0} 顆星（共 3 顆）">${stars(saved.stars[index + 1])}</span>` : '<span>即將開放</span>'}</li>`).join('')}</ul>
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
      if (cloudConnected(id)) {
        button.disabled = true;
        try {
          await cloud.record({ kind: 'reset', subject: id, generation: cloud.generation(id) });
        } catch {
          button.disabled = false;
          window.alert('未能儲存重設，請檢查瀏覽器儲存空間後再試。');
          return;
        }
      } else {
        progress[id] = { ...blank(), generation: progressGeneration(id) + 1 };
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
  if (subject === 'soon' && mode === 'science') return subjectMap('science', focus);
  if (subject === 'soon' && Object.hasOwn(comingSoon, mode)) {
    const island = comingSoon[mode];
    return render(`<a class="back" href="#home">← 世界地圖</a>
      <section class="subject-hero upcoming-island ${island.color}">
        <h1>${island.title}島即將開放</h1>
        ${island.art ? `<div class="subject-art">${illustration(island.art, { alt: island.alt, sizes: heroSizes })}</div>` : ''}
        <div class="actions">${Object.entries(worlds).map(([id, world]) =>
          `<a class="button" href="#${id}">${world.title}</a>`).join('')}</div>
      </section>`, focus);
  }
  if (!Object.hasOwn(worlds, subject)) return home(focus);
  if (mode === 'report') return report(subject, focus);
  if (mode === 'related') {
    const question = banks[subject].find(q => encodeURIComponent(q.id) === rawLevel);
    return question ? start(subject, mode, question.level, [question]) : subjectMap(subject, focus);
  }
  if (subject === 'korean' && mode === 'unit') { const unit = koreanUnits.find(u=>u.id===rawLevel); return unit ? start(subject,mode,unit.id,unitPool(unit)) : subjectMap(subject,focus); }
  const level = Number(rawLevel);
  if (subject === 'korean' && mode === 'chapterboss' && banks.korean.filter(q=>q.level===level).length>=20) return start(subject,mode,level,banks.korean.filter(q=>q.level===level));
  if (mode === 'review' || (!worlds[subject].partial && (mode === 'boss' || mode === 'exam')) ||
      (mode === 'level' && Number.isInteger(level) && level >= 1 && level <= worlds[subject].levels.length &&
        levelReady(subject, level))) {
    return start(subject, mode, level);
  }
  subjectMap(subject, focus);
}

try {
  const response = await fetch('./data/questions.json', { cache: 'no-store' });
  if (!response.ok) throw new Error(`Question bank HTTP ${response.status}`);
  const bank = await response.json();
  const unitsResponse = await fetch('./data/korean-subunits.json', {cache:'no-store'});
  if (unitsResponse.ok) koreanUnits = (await unitsResponse.json()).units;
  const mapped = new Set(koreanUnits.flatMap(u=>u.questionIds));
  console.warn('Unmapped Korean questions', bank.filter(q=>q.subject==='korean'&&!mapped.has(q.id)).map(q=>q.id));
  banks = Object.fromEntries(Object.keys(worlds).map(subject => [subject, bank.filter(q => q.subject === subject)]));
  levelCounts = Object.fromEntries(Object.entries(banks).map(([subject, questions]) => {
    const counts = new Map();
    for (const { level } of questions) counts.set(level, (counts.get(level) ?? 0) + 1);
    return [subject, counts];
  }));
  cloud = initCloud({
    getProgress: () => Object.fromEntries(cloudSubjects.map(subject => {
      const { xp, attempts, correct, last, stars, boss } = progress[subject];
      return [subject, { xp, attempts, correct, last, stars, boss }];
    })),
    getLocalScience: () => {
      let science = progress.science;
      try { science = JSON.parse(localStorage.getItem(key('science'))) ?? science; } catch { /* Use memory. */ }
      const { xp, attempts, correct, last, stars, boss } = science;
      return { xp, attempts, correct, last, stars, boss };
    },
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
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('./offline.js', { type: 'module' }).catch(() => {});
  window.addEventListener('hashchange', () => route());
  route(false);
} catch (error) {
  console.error(error);
  render('<section class="card"><h1>無法載入題庫</h1><p>請透過網站伺服器開啟遊戲，然後重新載入。</p><a class="button" href="./">重新載入</a></section>', false);
}
