import { isVisualTask, gradeVisual, visualControls, visualReview } from './science-visual.js';

export const escape = value => String(value).replace(/[&<>"']/g, c => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[c]));

const hasAudio = q => q.type === 'listening' || q.type === 'dictation';
const normalize = text => text.normalize('NFKC').replace(/[.!?,。？！、]/g, '').trim().replace(/\s+/g, ' ');

export function gradeAnswer(q, answer) {
  if (isVisualTask(q)) return gradeVisual(q, answer);
  if (q.type === 'ordering') return q.answer.every((item, index) => item === answer[index]);
  if (q.type === 'dictation' && !q.options) return normalize(q.answer) === normalize(answer);
  return q.answer === answer;
}

export function answerControls(q, options, lang) {
  if (isVisualTask(q)) return visualControls(q);
  const audio = hasAudio(q) ? `<div class="audio-controls">
    <button type="button" data-speed="1">▶ 正常速度</button>
    <button type="button" data-speed="0.75">▶ 慢速</button>
    <button type="button" id="repeat-audio" disabled>重播</button>
    <p id="audio-status" role="status"></p>
    <button type="button" id="skip-audio" hidden>略過這道聆聽題</button>
  </div>` : '';
  if (options) return audio + `<div class="answers" lang="${q.type === 'dictation' ? 'ko' : lang}">
    ${options.map((option, i) => `<button class="answer${q.optionDiagrams?.[option] ? ' diagram-answer' : ''}" type="button"><span aria-hidden="true">${'ABCD'[i]}</span>${escape(option)}${diagramImage(q.optionDiagrams?.[option])}</button>`).join('')}
  </div>`;
  if (q.type === 'ordering') return `<div class="ordering">
    <p>依次選擇項目，排好後提交。</p>
    <ol id="chosen-order" aria-live="polite"></ol>
    <div class="actions">${q.shuffledOrder.map((item, i) => `<button type="button" data-order="${i}">${escape(item)}</button>`).join('')}</div>
    <div class="actions"><button type="button" id="undo-order" disabled>撤銷最後一項</button>
    <button type="button" id="submit-order" class="primary" disabled>提交答案</button></div>
  </div>`;
  return audio + `<form id="written-answer">
    <label for="response">你的答案</label>
    <textarea id="response" lang="${q.korean ? 'ko' : lang}" spellcheck="false" rows="3" maxlength="1000" required></textarea>
    <button type="submit" class="primary">提交答案</button>
  </form>`;
}

export function bindControls(root, q, options, submit) {
  if (options) {
    root.querySelectorAll('.answer').forEach((button, i) => {
      button.addEventListener('click', () => submit(options[i]));
    });
  } else if (q.type === 'ordering') {
    const buttons = [...root.querySelectorAll('[data-order]')];
    const chosen = [];
    const undo = root.querySelector('#undo-order');
    const send = root.querySelector('#submit-order');
    function update() {
      root.querySelector('#chosen-order').innerHTML = chosen.map(i => `<li>${escape(q.shuffledOrder[i])}</li>`).join('');
      buttons.forEach((button, i) => { button.disabled = chosen.includes(i); });
      undo.disabled = chosen.length === 0;
      send.disabled = chosen.length !== buttons.length;
    }
    buttons.forEach((button, i) => {
      button.onclick = event => {
        chosen.push(i);
        update();
        if (event.detail === 0) (buttons.find(option => !option.disabled) ?? send).focus({ preventScroll: true });
      };
    });
    undo.onclick = event => {
      const restored = buttons[chosen.pop()];
      update();
      if (event.detail === 0) restored.focus({ preventScroll: true });
    };
    send.onclick = () => submit(chosen.map(i => q.shuffledOrder[i]));
  } else {
    root.querySelector('#written-answer').onsubmit = event => {
      event.preventDefault();
      const value = root.querySelector('#response').value.trim();
      if (value) submit(value);
    };
  }
}

let releaseVoiceListener;
let utterance;

export function stopKoreanAudio() {
  releaseVoiceListener?.();
  releaseVoiceListener = undefined;
  if (utterance) {
    utterance = undefined;
    globalThis.speechSynthesis.cancel();
  }
}

export function bindKoreanAudio(root, q, skip) {
  if (!hasAudio(q)) return;
  const synth = globalThis.speechSynthesis;
  const status = root.querySelector('#audio-status');
  const controls = [...root.querySelectorAll('[data-speed]')];
  const replay = root.querySelector('#repeat-audio');
  const skipButton = root.querySelector('#skip-audio');
  skipButton.onclick = skip;
  let lastRate;
  let timer;

  function voice() {
    return synth?.getVoices().find(v => /^ko(?:[-_]|$)/i.test(v.lang));
  }

  function unavailable() {
    status.textContent = '未能播放韓語。請在裝置設定安裝或啟用韓語語音，或略過本題。';
    skipButton.hidden = false;
  }

  function refresh() {
    if (voice()) {
      clearTimeout(timer);
      status.textContent = '';
      skipButton.hidden = true;
    } else if (synth) {
      status.textContent = '正在載入韓語語音…';
    }
  }

  function play(rate) {
    const selected = voice();
    if (!selected) {
      unavailable();
      return;
    }
    utterance = undefined;
    synth.cancel();
    const next = new SpeechSynthesisUtterance(q.korean.transcript);
    next.lang = 'ko-KR';
    next.voice = selected;
    next.rate = rate;
    next.onend = () => { if (utterance === next) status.textContent = ''; };
    next.onerror = () => { if (utterance === next) unavailable(); };
    utterance = next;
    synth.speak(next);
    status.textContent = rate === 1 ? '正在播放韓語…' : '正在慢速播放韓語…';
    lastRate = rate;
    replay.disabled = false;
  }

  if (synth && globalThis.SpeechSynthesisUtterance) {
    synth.addEventListener('voiceschanged', refresh);
    timer = setTimeout(() => { if (!voice()) unavailable(); }, 2000);
    releaseVoiceListener = () => {
      clearTimeout(timer);
      synth.removeEventListener('voiceschanged', refresh);
    };
    refresh();
    controls.forEach(button => { button.onclick = () => play(Number(button.dataset.speed)); });
    replay.onclick = () => play(lastRate);
  } else {
    controls.forEach(button => { button.disabled = true; });
    unavailable();
  }
}

function diagramImage(diagram) {
  const path = diagram?.src;
  return typeof path === 'string' && /^assets\/science\/[a-z0-9_-]+\.svg$/i.test(path) && diagram.alt
    ? `<img class="science-diagram" src="./${escape(path)}" alt="${escape(diagram.alt)}">` : '';
}

// Optional material supplied by the question bank.
export function questionMaterial(q) {
  const { circuitDiagram, chemicalEquation, experiment, dataTable } = q;
  const image = diagramImage(circuitDiagram);
  const diagram = image ? `<figure>${image}${circuitDiagram.caption ?
    `<figcaption>${escape(circuitDiagram.caption)}</figcaption>` : ''}</figure>` : '';
  const equation = typeof chemicalEquation === 'string' && chemicalEquation
    ? `<p class="science-equation"><code>${escape(chemicalEquation)}</code></p>` : '';
  const notes = Array.isArray(experiment?.observations) ? experiment.observations : [];
  const experimentText = experiment?.description || notes.length
    ? `<section><h2>${escape(experiment.title ?? '實驗資料')}</h2>
      ${experiment.description ? `<p>${escape(experiment.description)}</p>` : ''}
      ${listItems(notes)}</section>` : '';
  const table = Array.isArray(dataTable?.headers) && dataTable.headers.length &&
    Array.isArray(dataTable.rows) && dataTable.rows.every(row => Array.isArray(row) && row.length === dataTable.headers.length)
    ? `<div class="science-data" tabindex="0" role="region" aria-label="${escape(dataTable.caption ?? '資料表')}">
      <table><caption>${escape(dataTable.caption ?? '資料表')}</caption>
        <thead><tr>${dataTable.headers.map(cell => `<th scope="col">${escape(cell)}</th>`).join('')}</tr></thead>
        <tbody>${dataTable.rows.map(row => `<tr>${row.map(cell => `<td>${escape(cell)}</td>`).join('')}</tr>`).join('')}</tbody>
      </table></div>` : '';
  const material = diagram + equation + experimentText + table;
  return material ? `<div class="question-material">${material}</div>` : '';
}

function listItems(items, tag = 'ul') {
  return Array.isArray(items) && items.length
    ? `<${tag}>${items.map(item => `<li>${escape(item)}</li>`).join('')}</${tag}>` : '';
}

function explanationSections(q, selected, related) {
  const steps = listItems(q.stepByStepExplanation, 'ol');
  const tips = listItems(q.memoryTips);
  const mistakes = listItems(q.commonMistakes);
  const reference = q.sourceReference;
  const pages = Array.isArray(reference?.pdfPages) ? reference.pdfPages.join('、') : reference?.pdfPages;
  const citation = [reference?.file, reference?.section && `第 ${reference.section} 節`, pages && `PDF 頁 ${pages}`]
    .filter(Boolean).join(' · ');
  const source = pages ? citation : q.source || citation;
  const analyses = (q.options ?? []).filter(option => typeof q.optionExplanations?.[option] === 'string');
  return `
    ${steps ? `<details open><summary>逐步解說</summary>${steps}</details>` : ''}
    ${analyses.length ? `<details><summary>選項分析</summary><dl>
      ${analyses.map(option => `<div><dt>${escape(option)}${option === q.answer ? ' · 正確' : ' · 干擾項'}${option === selected ? ' · 你選了' : ''}</dt>
        <dd>${escape(q.optionExplanations[option])}</dd></div>`).join('')}
    </dl></details>` : ''}
    ${tips ? `<details><summary>記憶提示</summary>${tips}</details>` : ''}
    ${mistakes ? `<details><summary>常見錯誤</summary>${mistakes}</details>` : ''}
    ${source ? `<details><summary>參考來源</summary><p>${escape(source)}</p></details>` : ''}
    ${related.length ? `<details><summary>相關練習</summary><ul>
      ${related.map(item => `<li><a href="#${escape(item.subject)}/related/${encodeURIComponent(item.id)}">${escape(item.question)}</a></li>`).join('')}
    </ul></details>` : ''}`;
}

export function answerDetails(q, { selected, related = [] } = {}) {
  const model = Array.isArray(q.answer) ? q.answer.join(' → ') : q.answer;
  const extra = explanationSections(q, selected, related);
  return `<p><strong>參考答案</strong> <span ${q.type === 'dictation' ? 'lang="ko"' : ''}>${escape(model)}</span></p>
    ${isVisualTask(q) ? visualReview(q, selected) : ''}
    <p>${escape(q.explanation)}</p>
    ${extra.trim() ? `<div class="explanation-details">${extra}</div>` : ''}
    ${q.rubric ? `<ul class="rubric">${q.rubric.map(item => `<li>${escape(item)}</li>`).join('')}</ul>` : ''}
    ${q.korean ? `<dl class="korean-notes">
      <div><dt>韓語原文</dt><dd lang="ko">${escape(q.korean.transcript)}</dd></div>
      <div><dt>繁中翻譯</dt><dd>${escape(q.korean.translation)}</dd></div>
      <div><dt>詞彙</dt><dd>${q.korean.vocabulary.map(escape).join(' · ')}</dd></div>
      <div><dt>文法</dt><dd>${escape(q.korean.grammar)}</dd></div>
    </dl>` : ''}`;
}
