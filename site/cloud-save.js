const storageKey = 'exam-quest:cloud:v1';
const lockName = 'exam-quest:cloud-storage';
// Keep local writes independent of network latency, even across tabs.
const uploadLock = 'exam-quest:cloud-upload';
const batchSize = 50;
const legacySubjects = ['chinese-history', 'english', 'ces', 'korean'];
export const cloudSubjects = Object.freeze([...legacySubjects, 'science']);

export const blank = () => ({ xp: 0, attempts: 0, correct: 0, last: {}, stars: {}, boss: null });

export function applyAnswer(progress, op) {
  progress.attempts++;
  progress.correct += Number(op.correct);
  progress.xp += op.xp;
  progress.last[op.question] = op.correct;
  if (op.chapter) progress.stars[op.chapter] = Math.max(progress.stars[op.chapter] || 0, op.rating);
  if (op.boss !== undefined) progress.boss = Math.max(progress.boss ?? 0, op.boss);
}

function mergeScience(progress, incoming) {
  for (const field of ['xp', 'attempts', 'correct']) progress[field] += incoming[field];
  for (const [id, correct] of Object.entries(incoming.last)) {
    progress.last[id] = Object.hasOwn(progress.last, id) ? progress.last[id] && correct : correct;
  }
  for (const [level, stars] of Object.entries(incoming.stars)) {
    progress.stars[level] = Math.max(progress.stars[level] ?? 0, stars);
  }
}

function project(state) {
  const result = Object.fromEntries(cloudSubjects.filter(subject => subject !== 'science' || state.confirmed.science).map(subject => [
    subject, structuredClone(state.confirmed[subject] ?? { generation: 0, progress: blank() }),
  ]));
  for (const op of state.pending) {
    const record = result[op.subject];
    if (!record || record.generation !== op.generation) continue;
    if (op.kind === 'reset') {
      record.generation++;
      record.progress = blank();
    } else if (op.kind === 'import-science') {
      mergeScience(record.progress, op.progress);
    } else {
      applyAnswer(record.progress, op);
    }
  }
  return result;
}

function read() {
  try {
    return JSON.parse(localStorage.getItem(storageKey));
  } catch {
    return null;
  }
}

function newCode() {
  return Array.from(crypto.getRandomValues(new Uint8Array(32)), byte => byte.toString(16).padStart(2, '0')).join('');
}

async function loadConfig() {
  try {
    const response = await fetch('./cloud-config.json');
    const config = await response.json();
    const url = new URL(config.url);
    if ((url.protocol === 'https:' || url.origin === location.origin) && typeof config.key === 'string' && config.key.startsWith('sb_publishable_')) {
      return { url: url.origin, key: config.key };
    }
  } catch {
    // Local play is available even when cloud configuration cannot load.
  }
  return null;
}

export function initCloud({ getProgress, getLocalScience, onProgress }) {
  const config = loadConfig();
  let state = read();
  let status = '';
  let linking = false;
  let syncing = false;
  let timer;
  const dialog = document.querySelector('#cloud-dialog');

  function refresh() {
    if (!state) return;
    onProgress(project(state));
  }

  function persist(next) {
    localStorage.setItem(storageKey, JSON.stringify(next));
    state = next;
    refresh();
  }

  function statusLine(message) {
    status = message;
    dialog.querySelector('[role="status"]').textContent = message;
  }

  function showControls() {
    dialog.querySelector('#cloud-connect').hidden = Boolean(state);
    dialog.querySelector('#cloud-connected').hidden = !state;
    dialog.querySelector('#cloud-code').value = state?.code.match(/.{1,8}/g).join('-') ?? '';
    statusLine(status);
  }

  async function request(code, initial, operations = []) {
    const settings = await config;
    if (!settings) throw new Error('configuration');
    const response = await fetch(settings.url + '/rest/v1/rpc/exam_quest_sync', {
      method: 'POST',
      headers: { apikey: settings.key, 'Content-Type': 'application/json' },
      body: JSON.stringify({ save_code: code, initial_progress: initial, operations }),
      signal: AbortSignal.timeout(12000),
    });
    if (!response.ok) throw new Error('request');
    const data = await response.json();
    if (data && legacySubjects.some(subject => !data[subject])) throw new Error('upgrade');
    return data;
  }

  function withScienceImport(next) {
    if (!next.confirmed.science || next.scienceImported) return next;
    const local = getLocalScience();
    const needsImport = next.confirmed.science.generation === 0 && local.attempts > 0;
    return {
      ...next, scienceImported: true,
      pending: needsImport ? [...next.pending, {
        id: crypto.randomUUID(), kind: 'import-science', subject: 'science', generation: 0, progress: local,
      }] : next.pending,
    };
  }

  function schedule(delay = 650) {
    clearTimeout(timer);
    if (state) timer = setTimeout(sync, delay);
  }

  async function sync() {
    if (!state || syncing || linking) return;
    syncing = true;
    let delay = 25000;
    try {
      await navigator.locks.request(uploadLock, async () => {
        const saved = read();
        if (!saved) return;
        state = saved;
        const batch = saved.pending.slice(0, batchSize);
        const confirmed = await request(saved.code, null, batch);
        if (!confirmed) throw new Error('missing');
        const sent = new Set(batch.map(op => op.id));
        await navigator.locks.request(lockName, () => {
          const latest = read();
          if (!latest || latest.code !== saved.code) return;
          // A four-subject server can still sync the original subjects during rollout.
          persist(withScienceImport({ ...latest, confirmed, pending: latest.pending.filter(op => !sent.has(op.id)) }));
        });
        statusLine(state.pending.length ? '同步中…' : '已同步');
        if (state.pending.length) delay = 0;
      });
    } catch (error) {
      statusLine(error.message === 'upgrade' ? '雲端存檔需要更新。新進度已儲存在此裝置。' :
        '暫時未能同步。新進度已儲存在此裝置，稍後會再試。');
    } finally {
      syncing = false;
      schedule(delay);
    }
  }

  async function connect(code, create) {
    if (linking) return;
    if (!navigator.locks || !crypto.randomUUID) {
      statusLine('此瀏覽器未能使用雲端存檔。請用支援嘅瀏覽器開啟 HTTPS 網址。');
      return;
    }
    linking = true;
    const controls = [...dialog.querySelectorAll('#cloud-connect button, #cloud-close')];
    controls.forEach(button => { button.disabled = true; });
    statusLine('連接中…');
    try {
      await navigator.locks.request(lockName, async () => {
        const existing = read();
        if (existing) {
          state = existing;
          refresh();
          showControls();
          statusLine('此瀏覽器已連接雲端存檔。');
          return;
        }
        const initial = create ? getProgress() : null;
        // Import Science as a separate idempotent operation after capability detection.
        if (initial) delete initial.science;
        const confirmed = await request(code, initial);
        if (!confirmed) {
          statusLine('搵唔到呢個存檔。請核對存檔碼。');
          return;
        }
        persist(withScienceImport({ code, confirmed, pending: [] }));
        showControls();
        statusLine(state.pending.length ? '等待同步…' : '已同步');
      });
    } catch (error) {
      const messages = {
        configuration: '此網站仍未設定雲端存檔。',
        upgrade: '雲端存檔需要更新。',
      };
      statusLine(messages[error.message] ?? '未能連接雲端存檔，請稍後再試。');
    } finally {
      linking = false;
      controls.forEach(button => { button.disabled = false; });
      schedule();
    }
  }

  async function recordMany(operations, sessionKey) {
    if (!state) return;
    const queued = operations.map(operation => ({ ...operation, id: operation.id ?? crypto.randomUUID() }));
    try {
      await navigator.locks.request(lockName, () => {
        const saved = read();
        if (!saved) throw new Error('missing local save');
        const receipts = saved.practiceReceipts?.[sessionKey] ?? [];
        const pending = queued.filter(op => !receipts.includes(op.id) && !saved.pending.some(item => item.id === op.id));
        if (!pending.length) return;
        const practiceReceipts = sessionKey
          ? { ...saved.practiceReceipts, [sessionKey]: [...receipts, ...pending.map(op => op.id)].slice(-300) }
          : saved.practiceReceipts;
        persist({ ...saved, practiceReceipts, pending: [...saved.pending, ...pending] });
      });
      statusLine('等待同步…');
      schedule();
    } catch {
      statusLine('瀏覽器未能儲存同步資料。請保留此頁並檢查儲存空間。');
      throw new Error('cloud storage');
    }
  }

  dialog.addEventListener('cancel', event => {
    if (linking) event.preventDefault();
  });
  document.querySelector('#open-cloud').onclick = () => {
    showControls();
    dialog.showModal();
    schedule(0);
  };
  dialog.querySelector('#cloud-create').onclick = () => connect(newCode(), true);
  dialog.querySelector('#cloud-join').onsubmit = event => {
    event.preventDefault();
    const code = dialog.querySelector('#cloud-input').value.toLowerCase().replace(/[\s-]/g, '');
    if (!/^[0-9a-f]{64}$/.test(code)) {
      statusLine('請輸入完整存檔碼。');
      return;
    }
    if (legacySubjects.some(subject => getProgress()[subject].attempts) &&
        !window.confirm('載入雲端存檔會取代此裝置現有嘅本機進度。繼續？')) return;
    connect(code, false);
  };
  dialog.querySelector('#cloud-copy').onclick = async () => {
    const field = dialog.querySelector('#cloud-code');
    try {
      await navigator.clipboard.writeText(field.value);
      statusLine('已複製存檔碼');
    } catch {
      field.type = 'text';
      field.select();
      statusLine('可手動複製已選取嘅存檔碼。');
    }
  };
  dialog.querySelector('#cloud-sync').onclick = sync;
  window.addEventListener('online', () => schedule(0));
  window.addEventListener('storage', event => {
    if (event.key !== storageKey) return;
    state = read();
    refresh();
    showControls();
  });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) schedule(0);
  });
  refresh();
  schedule(0);

  return {
    supports(subject) { return Boolean(state?.confirmed?.[subject]); },
    generation(subject) { return state ? project(state)[subject].generation : 0; },
    record: operation => recordMany([operation]),
    recordMany,
  };
}
